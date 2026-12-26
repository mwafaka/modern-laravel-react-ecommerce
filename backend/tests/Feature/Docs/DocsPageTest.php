<?php

declare(strict_types=1);

use Symfony\Component\Yaml\Yaml;
use Tests\Support\OpenApi;

it('renders accessible documentation with a swagger mount and endpoint index', function (): void {
    $openApi = OpenApi::instance();
    $spec = $openApi->spec();
    $response = $this->get('/docs');

    $response->assertOk();
    expect($response->headers->get('Content-Type'))->toContain('text/html');

    $html = $response->getContent();
    expect($html)->toBeString();

    expect($html)
        ->toContain('<!DOCTYPE html>')
        ->toContain('<html lang="en">')
        ->toContain('<title>Veyra API reference · OpenAPI 3.1.0</title>')
        ->toContain('<meta name="description"')
        ->toContain('class="skip-link" href="#api-reference"')
        ->toContain('<header class="site-header">')
        ->toContain('<nav class="header-nav" aria-label="Documentation links">')
        ->toContain('href="/docs/openapi.yaml"')
        ->toContain('<main id="api-reference" class="shell main-content" tabindex="-1">')
        ->toContain('<section class="swagger-section" aria-label="Interactive API reference">')
        ->toContain('<div id="swagger-ui"></div>')
        ->toContain('<noscript>')
        ->toContain('/docs-assets/swagger-ui.css')
        ->toContain('/docs-assets/veyra-docs.css')
        ->toContain('/docs-assets/swagger-ui-bundle.js')
        ->toContain('/docs-assets/veyra-docs.js')
        // Scripts and styles load from self-hosted assets so the production
        // CSP can keep script-src 'self' without 'unsafe-inline'.
        ->not->toContain('<style>')
        ->not->toContain('<script>')
        ->not->toContain('SwaggerUIBundle({');

    $operationCount = 0;
    $summaries = [];

    foreach ($spec['paths'] ?? [] as $path => $pathItem) {
        if (! is_string($path) || ! is_array($pathItem)) {
            continue;
        }

        expect($html)->toContain($path);

        foreach (['get', 'post', 'put', 'patch', 'delete'] as $method) {
            $operation = $pathItem[$method] ?? null;

            if (! is_array($operation)) {
                continue;
            }

            $operationCount++;
            $summary = $operation['summary'] ?? null;

            if (is_string($summary)) {
                $summaries[] = $summary;
            }
        }
    }

    expect($html)->toContain("Accessible endpoint index ({$operationCount} operations)");

    foreach (array_values(array_unique($summaries)) as $summary) {
        expect($html)->toContain(e($summary));
    }

    expect($html)->toContain('<h2 id="endpoint-tag-admin-categories"')
        ->toContain('<h2 id="endpoint-tag-auth"')
        ->toContain('<h2 id="endpoint-tag-system"');
});

it('serves the authoritative yaml document with raw specification headers', function (): void {
    $path = OpenApi::path();
    $contents = file_get_contents($path);

    expect($contents)->toBeString();

    $response = $this->get('/docs/openapi.yaml');
    $response->assertOk();

    expect($response->headers->get('Content-Type'))->toBe('application/yaml; charset=UTF-8');
    expect($response->headers->get('Content-Disposition'))->toBe('inline; filename="veyra-openapi.yaml"');
    expect($response->headers->get('Cache-Control'))->toContain('max-age=300');
    expect($response->getContent())->toBe($contents);

    $parsed = Yaml::parse((string) $response->getContent());
    expect($parsed)->toBeArray()
        ->and($parsed['openapi'] ?? null)->toBe('3.1.0')
        ->and($parsed['paths'] ?? null)->toBeArray();
});

it('ships self-hosted swagger ui assets with upstream license notices', function (): void {
    $directory = public_path('docs-assets');
    $files = [
        'swagger-ui.css',
        'swagger-ui-bundle.js',
        'veyra-docs.css',
        'veyra-docs.js',
        'LICENSE',
        'NOTICE',
        'swagger-ui-bundle.js.LICENSE.txt',
    ];

    foreach ($files as $file) {
        $path = $directory.DIRECTORY_SEPARATOR.$file;

        expect(is_file($path))->toBeTrue();
        expect(filesize($path))->toBeGreaterThan(0);
    }

    $css = file_get_contents($directory.DIRECTORY_SEPARATOR.'swagger-ui.css');
    $bundle = file_get_contents($directory.DIRECTORY_SEPARATOR.'swagger-ui-bundle.js');
    $docsCss = file_get_contents($directory.DIRECTORY_SEPARATOR.'veyra-docs.css');
    $docsJs = file_get_contents($directory.DIRECTORY_SEPARATOR.'veyra-docs.js');

    expect($css)->toBeString()->toContain('.swagger-ui');
    expect($bundle)->toBeString()->toContain('SwaggerUIBundle');
    expect($docsCss)->toBeString()->toContain('.swagger-section');
    expect($docsJs)->toBeString()
        ->toContain("url: '/docs/openapi.yaml'")
        ->toContain('deepLinking: true')
        ->toContain('withCredentials: true')
        ->toContain('requestInterceptor')
        ->toContain('onComplete: annotateSwagger')
        ->toContain("setAttribute('aria-label', 'API server')")
        ->toContain('data-param-name="X-XSRF-TOKEN"')
        ->toContain("closest('.try-out__btn')")
        ->toContain("fetch('/sanctum/csrf-cookie'")
        ->toContain('X-XSRF-TOKEN');
});
