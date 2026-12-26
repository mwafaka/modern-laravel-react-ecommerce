<?php

declare(strict_types=1);

use App\Http\Requests\Admin\DashboardRequest;
use App\Http\Requests\Admin\ListCategoriesRequest;
use App\Http\Requests\Admin\ListCustomersRequest;
use App\Http\Requests\Admin\StoreCategoryRequest;
use App\Http\Requests\Admin\StoreProductRequest;
use App\Http\Requests\Admin\UpdateCategoryRequest;
use App\Http\Requests\Admin\UpdateCustomerRequest;
use App\Http\Requests\Admin\UpdateOrderStatusRequest;
use App\Http\Requests\Admin\UpdateProductRequest;
use App\Http\Requests\Admin\UploadProductImageRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Requests\Cart\AddCartItemRequest;
use App\Http\Requests\Cart\UpdateCartItemRequest;
use App\Http\Requests\Catalog\ListProductsRequest;
use App\Http\Requests\Checkout\CheckoutRequest;
use App\Http\Requests\Orders\CancelOrderRequest;
use App\Http\Requests\Orders\ListOrdersRequest;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Route;
use ReflectionClass;
use Tests\Support\OpenApi;

it('publishes a valid OpenAPI 3.1 document with resolvable references and unique operation ids', function (): void {
    $openApi = OpenApi::instance();
    $spec = $openApi->spec();

    expect($spec['openapi'] ?? null)->toBeString()->toStartWith('3.1.');
    expect($spec['info']['title'] ?? null)->toBe('Veyra API');
    expect($spec['info']['version'] ?? null)->toBeString()->not->toBe('');
    expect($spec['servers'] ?? null)->toBeArray()->not->toBeEmpty();

    $declaredTags = [];

    foreach (is_array($spec['tags'] ?? null) ? $spec['tags'] : [] as $tag) {
        if (is_array($tag) && is_string($tag['name'] ?? null)) {
            $declaredTags[] = $tag['name'];
        }
    }

    expect($declaredTags)->not->toBeEmpty();

    $refs = [];
    $walk = static function (mixed $node) use (&$walk, &$refs): void {
        if (! is_array($node)) {
            return;
        }

        foreach ($node as $key => $value) {
            if ($key === '$ref' && is_string($value)) {
                $refs[] = $value;

                continue;
            }

            $walk($value);
        }
    };
    $walk($spec);

    expect($refs)->not->toBeEmpty();

    foreach (array_values(array_unique($refs)) as $ref) {
        expect($ref)->toStartWith('#/');
        // resolvePointer throws on dangling references.
        expect($openApi->resolvePointer($ref))->not->toBeNull();
    }

    $paths = $spec['paths'] ?? null;
    expect($paths)->toBeArray()->not->toBeEmpty();

    $operationIds = [];
    $methods = ['get', 'post', 'put', 'patch', 'delete'];

    foreach ($paths as $path => $pathItem) {
        if (! is_string($path) || ! is_array($pathItem)) {
            continue;
        }

        expect($path)->toStartWith('/');
        preg_match_all('/\{([^}]+)\}/', $path, $matches);
        /** @var list<string> $templateParams */
        $templateParams = $matches[1];
        sort($templateParams);

        foreach ($methods as $method) {
            $operation = $pathItem[$method] ?? null;

            if (! is_array($operation)) {
                continue;
            }

            $id = $operation['operationId'] ?? null;

            if (! is_string($id) || $id === '') {
                $this->fail("Missing operationId for {$method} {$path}.");
            }

            expect($operationIds)->not->toHaveKey($id);
            $operationIds[$id] = true;

            $tags = $operation['tags'] ?? null;
            expect($tags)->toBeArray()->not->toBeEmpty();

            foreach (is_array($tags) ? $tags : [] as $tag) {
                expect($declaredTags)->toContain($tag);
            }

            expect($operation['summary'] ?? null)->toBeString()->not->toBe('');
            expect($operation['description'] ?? null)->toBeString()->not->toBe('');
            expect($operation['responses'] ?? null)->toBeArray()->not->toBeEmpty();

            $pathParameters = [];

            foreach ($openApi->parametersFor($id) as $parameter) {
                if (($parameter['in'] ?? null) === 'path') {
                    $name = $parameter['name'] ?? null;
                    expect($name)->toBeString();
                    $pathParameters[] = $name;
                }
            }

            sort($pathParameters);
            expect($pathParameters)->toBe($templateParams);

            $responses = $operation['responses'];

            foreach (is_array($responses) ? $responses : [] as $status => $response) {
                expect((string) $status)->toMatch('/^[1-5]\d\d$/');

                $resolved = $openApi->resolveNode($response);
                expect($resolved['description'] ?? null)->toBeString()->not->toBe('');

                $content = $resolved['content'] ?? null;

                if (is_array($content)) {
                    foreach ($content as $media) {
                        if (is_array($media)) {
                            expect($media['schema'] ?? null)->toBeArray();
                        }
                    }
                }
            }
        }
    }

    expect(count($operationIds))->toBe(36);
});

it('covers every application route and method in both directions', function (): void {
    $openApi = OpenApi::instance();
    $methods = ['get', 'post', 'put', 'patch', 'delete'];
    $documented = [];

    foreach ($openApi->spec()['paths'] ?? [] as $path => $pathItem) {
        if (! is_string($path) || ! is_array($pathItem)) {
            continue;
        }

        foreach ($methods as $method) {
            if (is_array($pathItem[$method] ?? null)) {
                $documented[] = strtoupper($method).' '.$path;
            }
        }
    }

    sort($documented);

    // The HTML documentation routes are intentionally outside the API contract
    // and are covered by DocsPageTest instead.
    $ignoredDocumentationRoutes = ['GET /docs', 'GET /docs/openapi.yaml'];
    $actual = [];

    foreach (Route::getRoutes()->getRoutes() as $route) {
        $uri = '/'.ltrim($route->uri(), '/');

        foreach ($route->methods() as $method) {
            $method = strtoupper($method);

            if (! in_array($method, ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], true)) {
                continue;
            }

            $entry = $method.' '.$uri;

            if (in_array($entry, $ignoredDocumentationRoutes, true)) {
                continue;
            }

            $actual[] = $entry;
        }
    }

    $actual = array_values(array_unique($actual));
    sort($actual);

    expect($documented)->toBe($actual);
});

it('documents authentication, csrf headers, and error responses consistently', function (): void {
    $openApi = OpenApi::instance();
    $publicOperations = [
        'getHealth',
        'getCsrfCookie',
        'listCategories',
        'listProducts',
        'getProduct',
        'register',
        'login',
    ];

    foreach ($openApi->spec()['paths'] ?? [] as $path => $pathItem) {
        if (! is_string($path) || ! is_array($pathItem)) {
            continue;
        }

        foreach (['get', 'post', 'put', 'patch', 'delete'] as $method) {
            $operation = $pathItem[$method] ?? null;

            if (! is_array($operation) || ! is_string($operation['operationId'] ?? null)) {
                continue;
            }

            $id = $operation['operationId'];
            $responses = is_array($operation['responses'] ?? null) ? $operation['responses'] : [];
            $parameters = $openApi->parametersFor($id);

            if (in_array($id, $publicOperations, true)) {
                expect($operation['security'] ?? null)->toBe([]);
            } else {
                expect($operation['security'] ?? null)->toBeNull();

                // Logout stays available to deactivated accounts so an inactive
                // session can still be invalidated, so it documents no 403.
                $expected = $id === 'logout'
                    ? ['401', '429', '500']
                    : ['401', '403', '429', '500'];

                expect($responses)->toHaveKeys($expected);
            }

            if (str_starts_with($path, '/api/v1/')) {
                expect($responses)->toHaveKeys(['429', '500']);
            }

            if (str_starts_with($path, '/api/v1/') && in_array($method, ['post', 'patch', 'put', 'delete'], true)) {
                expect($responses)->toHaveKey('419');

                $csrfHeaders = array_values(array_filter(
                    $parameters,
                    static fn (array $parameter): bool => ($parameter['name'] ?? null) === 'X-XSRF-TOKEN'
                        && ($parameter['in'] ?? null) === 'header',
                ));

                expect($csrfHeaders)->toHaveCount(1);
                expect($csrfHeaders[0]['required'] ?? null)->toBeTrue();
            }
        }
    }

    $securityScheme = $openApi->resolvePointer('#/components/securitySchemes/sanctumSession');
    expect($securityScheme)->toBeArray()
        ->and($securityScheme['type'] ?? null)->toBe('apiKey')
        ->and($securityScheme['in'] ?? null)->toBe('cookie')
        ->and($securityScheme['name'] ?? null)->toBe('veyra-session');
});

it('mirrors every FormRequest query and body field and required flag in the spec', function (): void {
    $openApi = OpenApi::instance();

    /**
     * operationId => [FormRequest class, location, content type]
     *
     * @var array<string, array{class-string<FormRequest>, 'query'|'body', string}> $mapping
     */
    $mapping = [
        'listProducts' => [ListProductsRequest::class, 'query', 'application/json'],
        'register' => [RegisterRequest::class, 'body', 'application/json'],
        'login' => [LoginRequest::class, 'body', 'application/json'],
        'addCartItem' => [AddCartItemRequest::class, 'body', 'application/json'],
        'updateCartItem' => [UpdateCartItemRequest::class, 'body', 'application/json'],
        'checkout' => [CheckoutRequest::class, 'body', 'application/json'],
        'cancelOrder' => [CancelOrderRequest::class, 'body', 'application/json'],
        'listOrders' => [ListOrdersRequest::class, 'query', 'application/json'],
        'getAdminDashboard' => [DashboardRequest::class, 'query', 'application/json'],
        'listAdminCategories' => [ListCategoriesRequest::class, 'query', 'application/json'],
        'createAdminCategory' => [StoreCategoryRequest::class, 'body', 'application/json'],
        'updateAdminCategory' => [UpdateCategoryRequest::class, 'body', 'application/json'],
        'listAdminProducts' => [App\Http\Requests\Admin\ListProductsRequest::class, 'query', 'application/json'],
        'createAdminProduct' => [StoreProductRequest::class, 'body', 'application/json'],
        'updateAdminProduct' => [UpdateProductRequest::class, 'body', 'application/json'],
        'uploadAdminProductImage' => [UploadProductImageRequest::class, 'body', 'multipart/form-data'],
        'listAdminOrders' => [App\Http\Requests\Admin\ListOrdersRequest::class, 'query', 'application/json'],
        'updateAdminOrderStatus' => [UpdateOrderStatusRequest::class, 'body', 'application/json'],
        'listAdminCustomers' => [ListCustomersRequest::class, 'query', 'application/json'],
        'updateAdminCustomer' => [UpdateCustomerRequest::class, 'body', 'application/json'],
    ];

    $formRequestFiles = glob(dirname(__DIR__, 3).'/app/Http/Requests/*/*.php');
    expect($formRequestFiles)->toBeArray();
    expect($mapping)->toHaveCount(count($formRequestFiles === false ? [] : $formRequestFiles));

    foreach ($mapping as $operationId => [$requestClass, $location, $contentType]) {
        $reflection = new ReflectionClass($requestClass);
        $request = $reflection->newInstance();
        /** @var array<string, mixed> $rules */
        $rules = $reflection->getMethod('rules')->invoke($request);

        /** @var list<string> $expectedFields */
        $expectedFields = [];
        /** @var list<string> $expectedRequired */
        $expectedRequired = [];

        foreach ($rules as $field => $fieldRules) {
            $expectedFields[] = $field;

            $ruleList = is_string($fieldRules)
                ? explode('|', $fieldRules)
                : (is_array($fieldRules) ? $fieldRules : []);
            $ruleNames = array_values(array_filter($ruleList, 'is_string'));

            $hasRequired = in_array('required', $ruleNames, true);
            $hasSometimes = in_array('sometimes', $ruleNames, true);

            if ($hasRequired && ! $hasSometimes) {
                $expectedRequired[] = $field;
            }

            if (in_array('confirmed', $ruleNames, true)) {
                $confirmation = $field.'_confirmation';
                $expectedFields[] = $confirmation;

                if ($hasRequired && ! $hasSometimes) {
                    $expectedRequired[] = $confirmation;
                }
            }
        }

        sort($expectedFields);
        sort($expectedRequired);

        if ($location === 'query') {
            /** @var list<string> $documentedFields */
            $documentedFields = [];

            foreach ($openApi->parametersFor($operationId) as $parameter) {
                if (($parameter['in'] ?? null) === 'query' && is_string($parameter['name'] ?? null)) {
                    $documentedFields[] = $parameter['name'];
                    expect($parameter['required'] ?? false)->toBeFalse();
                }
            }

            sort($documentedFields);
            expect($documentedFields)->toBe($expectedFields);
        } else {
            $schema = $openApi->requestSchema($operationId, $contentType);
            expect($schema)->toBeArray();

            $properties = is_array($schema) && is_array($schema['properties'] ?? null) ? $schema['properties'] : [];
            $documentedFields = array_map('strval', array_keys($properties));
            sort($documentedFields);

            $documentedRequired = is_array($schema) && is_array($schema['required'] ?? null)
                ? array_map('strval', $schema['required'])
                : [];
            sort($documentedRequired);

            expect($documentedFields)->toBe($expectedFields);
            expect($documentedRequired)->toBe($expectedRequired);
        }
    }
});

it('keeps all embedded request and response examples valid against their schemas', function (): void {
    $openApi = OpenApi::instance();
    $spec = $openApi->spec();
    $checked = 0;

    foreach ($spec['paths'] ?? [] as $pathItem) {
        if (! is_array($pathItem)) {
            continue;
        }

        foreach (['get', 'post', 'put', 'patch', 'delete'] as $method) {
            $operation = $pathItem[$method] ?? null;

            if (! is_array($operation)) {
                continue;
            }

            $id = is_string($operation['operationId'] ?? null) ? $operation['operationId'] : $method;

            $requestBody = $operation['requestBody'] ?? null;

            if (is_array($requestBody)) {
                $resolvedBody = $openApi->resolveNode($requestBody);
                $content = is_array($resolvedBody['content'] ?? null) ? $resolvedBody['content'] : [];

                foreach ($content as $media) {
                    if (! is_array($media) || ! is_array($media['schema'] ?? null) || ! array_key_exists('example', $media)) {
                        continue;
                    }

                    $errors = $openApi->validateSchemaNode($media['schema'], $media['example']);
                    expect(implode(PHP_EOL, $errors))->toBe('');
                    $checked++;
                }
            }

            $responses = is_array($operation['responses'] ?? null) ? $operation['responses'] : [];

            foreach ($responses as $status => $response) {
                $resolved = $openApi->resolveNode($response);
                $content = is_array($resolved['content'] ?? null) ? $resolved['content'] : [];

                foreach ($content as $media) {
                    if (! is_array($media) || ! is_array($media['schema'] ?? null)) {
                        continue;
                    }

                    $examples = is_array($media['examples'] ?? null) ? $media['examples'] : [];

                    if (array_key_exists('example', $media)) {
                        $examples['default'] = ['value' => $media['example']];
                    }

                    foreach ($examples as $name => $example) {
                        if (! is_array($example) || ! array_key_exists('value', $example)) {
                            continue;
                        }

                        $errors = $openApi->validateSchemaNode($media['schema'], $example['value']);
                        expect(implode(PHP_EOL, $errors))->toBe('');
                        $checked++;
                    }
                }
            }
        }
    }

    expect($checked)->toBeGreaterThan(10);
});
