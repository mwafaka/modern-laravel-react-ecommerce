<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <meta name="description" content="Interactive OpenAPI 3.1 reference for the Veyra storefront and admin API.">
    <title>Veyra API reference · OpenAPI {{ $openapiVersion }}</title>
    <link rel="stylesheet" href="/docs-assets/swagger-ui.css">
    <link rel="stylesheet" href="/docs-assets/veyra-docs.css">
</head>
<body>
    <a class="skip-link" href="#api-reference">Skip to API reference</a>

    <header class="site-header">
        <div class="shell header-inner">
            <div class="brand">
                <a class="brand-link" href="/docs">Veyra</a>
                <span class="brand-divider" aria-hidden="true"></span>
                <span class="brand-product">API documentation</span>
            </div>
            <nav class="header-nav" aria-label="Documentation links">
                <a href="/docs/openapi.yaml">Raw OpenAPI spec</a>
            </nav>
        </div>
    </header>

    <main id="api-reference" class="shell main-content" tabindex="-1">
        <div class="intro">
            <p class="eyebrow">OpenAPI {{ $openapiVersion }}</p>
            <h1>Veyra API reference</h1>
            <p class="lead">
                Explore the REST endpoints behind the Veyra storefront and admin console. The
                contract documents cookie-based Sanctum authentication, request validation,
                response envelopes, and stable error codes.
            </p>
            <p class="meta">
                Spec version {{ $specVersion }} &middot; Base path <code>/api/v1</code> &middot;
                {{ $operationCount }} documented operations &middot;
                <a href="/docs/openapi.yaml">Download the raw OpenAPI YAML</a>
            </p>
            <noscript>
                <p class="notice">
                    JavaScript is disabled, so the interactive Swagger UI cannot load. Use the
                    endpoint index below or read the raw OpenAPI spec linked above.
                </p>
            </noscript>
        </div>

        <details class="endpoint-index">
            <summary>Accessible endpoint index ({{ $operationCount }} operations)</summary>
            <div class="endpoint-groups">
                @foreach ($groups as $tag => $operations)
                    <section class="endpoint-group" aria-labelledby="endpoint-tag-{{ \Illuminate\Support\Str::slug($tag) }}">
                        <h2 id="endpoint-tag-{{ \Illuminate\Support\Str::slug($tag) }}">{{ $tag }}</h2>
                        <ul class="endpoint-list">
                            @foreach ($operations as $operation)
                                <li>
                                    <span class="method method--{{ strtolower($operation['method']) }}">{{ $operation['method'] }}</span>
                                    <code>{{ $operation['path'] }}</code>
                                    <span class="endpoint-summary">{{ $operation['summary'] }}</span>
                                </li>
                            @endforeach
                        </ul>
                    </section>
                @endforeach
            </div>
        </details>

        <section class="swagger-section" aria-label="Interactive API reference">
            <div id="swagger-ui"></div>
        </section>
    </main>

    <footer class="site-footer">
        <div class="shell footer-inner">
            <p>Veyra API documentation</p>
            <p><a href="/docs/openapi.yaml">OpenAPI 3.1 contract (YAML)</a></p>
        </div>
    </footer>

    <script src="/docs-assets/swagger-ui-bundle.js" defer></script>
    <script src="/docs-assets/veyra-docs.js" defer></script>
</body>
</html>
