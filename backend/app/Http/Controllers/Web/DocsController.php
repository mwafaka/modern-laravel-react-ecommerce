<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use Illuminate\Contracts\View\View;
use Illuminate\Http\Response;
use RuntimeException;
use Symfony\Component\Yaml\Yaml;

/**
 * Serves the public API reference and the raw OpenAPI 3.1 document.
 */
final class DocsController extends Controller
{
    public function show(): View
    {
        $spec = $this->parsedSpec();
        $groups = $this->endpointGroups($spec);
        $info = is_array($spec['info'] ?? null) ? $spec['info'] : [];

        return view('docs', [
            'groups' => $groups,
            'operationCount' => array_sum(array_map('count', $groups)),
            'specVersion' => is_string($info['version'] ?? null) ? $info['version'] : '1.0.0',
            'openapiVersion' => is_string($spec['openapi'] ?? null) ? $spec['openapi'] : '3.1.0',
        ]);
    }

    public function spec(): Response
    {
        $path = $this->specPath();
        $contents = file_get_contents($path);

        if ($contents === false) {
            throw new RuntimeException('Unable to read the OpenAPI specification.');
        }

        return response($contents, 200, [
            'Content-Type' => 'application/yaml; charset=UTF-8',
            'Content-Disposition' => 'inline; filename="veyra-openapi.yaml"',
            'Cache-Control' => 'public, max-age=300',
        ]);
    }

    private function specPath(): string
    {
        return base_path('../docs/openapi.yaml');
    }

    /**
     * @return array<string, mixed>
     */
    private function parsedSpec(): array
    {
        $parsed = Yaml::parseFile($this->specPath());

        if (! is_array($parsed)) {
            throw new RuntimeException('The OpenAPI specification must be a YAML mapping.');
        }

        /** @var array<string, mixed> $parsed */
        return $parsed;
    }

    /**
     * Build a server-rendered endpoint index for the accessible fallback.
     *
     * @param  array<string, mixed>  $spec
     * @return array<string, list<array{method: string, path: string, summary: string}>>
     */
    private function endpointGroups(array $spec): array
    {
        $paths = $spec['paths'] ?? null;

        if (! is_array($paths)) {
            return [];
        }

        $groups = [];

        foreach (is_array($spec['tags'] ?? null) ? $spec['tags'] : [] as $tag) {
            if (is_array($tag) && is_string($tag['name'] ?? null)) {
                $groups[$tag['name']] = [];
            }
        }

        $allowedMethods = ['get', 'post', 'put', 'patch', 'delete'];

        foreach ($paths as $path => $operations) {
            if (! is_string($path) || ! is_array($operations)) {
                continue;
            }

            foreach ($operations as $method => $operation) {
                if (! is_string($method) || ! in_array(strtolower($method), $allowedMethods, true) || ! is_array($operation)) {
                    continue;
                }

                $operationTags = $operation['tags'] ?? null;
                $tag = is_array($operationTags) && is_string($operationTags[0] ?? null)
                    ? $operationTags[0]
                    : 'Other';
                $summary = $operation['summary'] ?? '';

                $groups[$tag][] = [
                    'method' => strtoupper($method),
                    'path' => $path,
                    'summary' => is_string($summary) ? $summary : '',
                ];
            }
        }

        return array_filter($groups, static fn (array $operations): bool => $operations !== []);
    }
}
