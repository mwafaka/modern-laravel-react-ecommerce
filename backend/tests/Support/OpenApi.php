<?php

declare(strict_types=1);

namespace Tests\Support;

use JsonException;
use Opis\JsonSchema\Errors\ErrorFormatter;
use Opis\JsonSchema\Resolvers\SchemaResolver;
use Opis\JsonSchema\SchemaLoader;
use Opis\JsonSchema\ValidationResult;
use Opis\JsonSchema\Validator;
use RuntimeException;
use Symfony\Component\Yaml\Yaml;

/**
 * Test-only access to docs/openapi.yaml and JSON Schema validation of real API
 * responses against the documented response schemas.
 */
final class OpenApi
{
    private const string SPEC_URI = 'https://veyra.test/openapi.json';

    private const string INLINE_URI = 'https://veyra.test/inline.json';

    private static ?self $instance = null;

    /** @var array<string, mixed> */
    private array $spec;

    private SchemaResolver $resolver;

    private Validator $validator;

    private function __construct()
    {
        $parsed = Yaml::parseFile(self::path());

        if (! is_array($parsed)) {
            throw new RuntimeException('docs/openapi.yaml must parse to a YAML mapping.');
        }

        /** @var array<string, mixed> $parsed */
        $this->spec = $parsed;
        $this->resolver = new SchemaResolver;
        $this->resolver->registerRaw(json_encode($this->spec, JSON_THROW_ON_ERROR), self::SPEC_URI);
        $this->validator = new Validator(new SchemaLoader(null, $this->resolver, true), 5, false);
    }

    public static function path(): string
    {
        return dirname(__DIR__, 3).'/docs/openapi.yaml';
    }

    public static function instance(): self
    {
        return self::$instance ??= new self;
    }

    /**
     * @return array<string, mixed>
     */
    public function spec(): array
    {
        return $this->spec;
    }

    /**
     * @return array{path: string, method: string, operation: array<string, mixed>, pathItem: array<string, mixed>}
     */
    public function operation(string $operationId): array
    {
        $paths = $this->spec['paths'] ?? null;

        if (! is_array($paths)) {
            throw new RuntimeException('The OpenAPI document has no paths.');
        }

        foreach ($paths as $path => $pathItem) {
            if (! is_string($path) || ! is_array($pathItem)) {
                continue;
            }

            foreach (['get', 'post', 'put', 'patch', 'delete'] as $method) {
                $operation = $pathItem[$method] ?? null;

                if (is_array($operation) && ($operation['operationId'] ?? null) === $operationId) {
                    /** @var array<string, mixed> $operation */
                    /** @var array<string, mixed> $pathItem */
                    return [
                        'path' => $path,
                        'method' => strtoupper($method),
                        'operation' => $operation,
                        'pathItem' => $pathItem,
                    ];
                }
            }
        }

        throw new RuntimeException("Operation {$operationId} is not documented in docs/openapi.yaml.");
    }

    /**
     * Resolve a local JSON Pointer reference such as #/components/schemas/User.
     */
    public function resolvePointer(string $ref): mixed
    {
        if (! str_starts_with($ref, '#/')) {
            throw new RuntimeException("Only local references are supported, got {$ref}.");
        }

        $node = $this->spec;

        foreach (explode('/', substr($ref, 2)) as $segment) {
            $segment = str_replace(['~1', '~0'], ['/', '~'], rawurldecode($segment));

            if (! is_array($node) || ! array_key_exists($segment, $node)) {
                throw new RuntimeException("Unresolved reference {$ref}.");
            }

            $node = $node[$segment];
        }

        return $node;
    }

    /**
     * Follow a $ref node (used for parameters, responses, and schemas).
     *
     * @return array<string, mixed>
     */
    public function resolveNode(mixed $node): array
    {
        for ($depth = 0; $depth < 10; $depth++) {
            if (! is_array($node)) {
                throw new RuntimeException('Expected an OpenAPI object.');
            }

            $ref = $node['$ref'] ?? null;

            if (! is_string($ref)) {
                /** @var array<string, mixed> $node */
                return $node;
            }

            $resolved = $this->resolvePointer($ref);

            if (! is_array($resolved)) {
                throw new RuntimeException("Reference {$ref} did not resolve to an object.");
            }

            $node = $resolved;
        }

        throw new RuntimeException('Reference chain is too deep.');
    }

    /**
     * Resolved parameters declared on the path item and the operation.
     *
     * @return list<array<string, mixed>>
     */
    public function parametersFor(string $operationId): array
    {
        $info = $this->operation($operationId);
        $parameters = [];

        foreach ([$info['pathItem']['parameters'] ?? [], $info['operation']['parameters'] ?? []] as $list) {
            if (! is_array($list)) {
                continue;
            }

            foreach ($list as $parameter) {
                $resolved = $this->resolveNode($parameter);

                if (! is_string($resolved['name'] ?? null) || ! is_string($resolved['in'] ?? null)) {
                    continue;
                }

                $parameters[$resolved['in'].':'.$resolved['name']] = $resolved;
            }
        }

        return array_values($parameters);
    }

    /**
     * Resolved request body schema for an operation, or null when there is none.
     *
     * @return array<string, mixed>|null
     */
    public function requestSchema(string $operationId, string $contentType = 'application/json'): ?array
    {
        $info = $this->operation($operationId);
        $body = $info['operation']['requestBody'] ?? null;

        if ($body === null) {
            return null;
        }

        $body = $this->resolveNode($body);
        $content = $body['content'] ?? null;

        if (! is_array($content)) {
            return null;
        }

        $media = $content[$contentType] ?? null;
        $schema = is_array($media) ? ($media['schema'] ?? null) : null;

        if ($schema === null) {
            return null;
        }

        return $this->resolveNode($schema);
    }

    /**
     * Validate data against a named component schema.
     *
     * @return list<string>
     */
    public function validateSchema(string $schemaName, mixed $data): array
    {
        return $this->validatePointer($data, '/components/schemas/'.$schemaName);
    }

    /**
     * @return list<string>
     */
    public function validatePointer(mixed $data, string $pointer): array
    {
        try {
            $encoded = json_encode($data, JSON_THROW_ON_ERROR);
            $normalized = json_decode($encoded, false, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $exception) {
            return ['Invalid JSON data: '.$exception->getMessage()];
        }

        $result = $this->validator->validate($normalized, self::SPEC_URI.'#'.$pointer);

        return $this->formatResult($result);
    }

    /**
     * Validate a decoded JSON response against the documented response schema.
     *
     * @return list<string>
     */
    public function responseErrors(string $operationId, string $status, mixed $data): array
    {
        $operation = $this->operation($operationId)['operation'];
        $responses = $operation['responses'] ?? null;

        if (! is_array($responses) || ! array_key_exists($status, $responses)) {
            return ["Operation {$operationId} does not document a {$status} response."];
        }

        $response = $this->resolveNode($responses[$status]);
        $schema = $response['content']['application/json']['schema'] ?? null;

        if (! is_array($schema)) {
            return ["Operation {$operationId} {$status} response has no application/json schema."];
        }

        /** @var array<string, mixed> $schema */
        return $this->validateSchemaNode($schema, $data);
    }

    /**
     * Validate data against a schema node that may be a local $ref or inline.
     *
     * @param  array<string, mixed>  $schema
     * @return list<string>
     */
    public function validateSchemaNode(array $schema, mixed $data): array
    {
        $ref = $schema['$ref'] ?? null;

        if (is_string($ref)) {
            if (! str_starts_with($ref, '#/')) {
                return ["Unsupported non-local reference {$ref}."];
            }

            return $this->validatePointer($data, substr($ref, 1));
        }

        // Inline schemas (for example the checkout 409 conflict) are wrapped in
        // a synthetic document that still exposes the components section for refs.
        $wrapper = [
            '$schema' => 'https://json-schema.org/draft/2020-12/schema',
            '$id' => self::INLINE_URI,
            'components' => $this->spec['components'] ?? [],
        ] + $schema;

        $this->resolver->registerRaw(json_encode($wrapper, JSON_THROW_ON_ERROR), self::INLINE_URI);

        try {
            $encoded = json_encode($data, JSON_THROW_ON_ERROR);
            $normalized = json_decode($encoded, false, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $exception) {
            return ['Invalid JSON data: '.$exception->getMessage()];
        }

        return $this->formatResult($this->validator->validate($normalized, self::INLINE_URI));
    }

    /**
     * @return list<string>
     */
    private function formatResult(mixed $result): array
    {
        if (! $result instanceof ValidationResult) {
            throw new RuntimeException('Unexpected validation result.');
        }

        if ($result->isValid()) {
            return [];
        }

        $error = $result->error();

        if ($error === null) {
            return ['Unknown JSON Schema validation error.'];
        }

        $messages = [];

        foreach ((new ErrorFormatter)->format($error, false) as $path => $message) {
            $messages[] = $path.': '.(is_string($message) ? $message : json_encode($message));
        }

        return $messages;
    }
}
