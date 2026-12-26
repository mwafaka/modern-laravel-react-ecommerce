document.addEventListener('DOMContentLoaded', function () {
    if (typeof window.SwaggerUIBundle !== 'function') {
        return;
    }

    var readCookie = function (name) {
        var prefix = name + '=';
        var parts = document.cookie ? document.cookie.split('; ') : [];

        for (var i = 0; i < parts.length; i += 1) {
            if (parts[i].indexOf(prefix) === 0) {
                return decodeURIComponent(parts[i].slice(prefix.length));
            }
        }

        return null;
    };

    var requestInterceptor = function (request) {
        var method = (request.method || 'GET').toUpperCase();

        if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
            return request;
        }

        return fetch('/sanctum/csrf-cookie', { credentials: 'include' }).then(function () {
            var token = readCookie('XSRF-TOKEN');

            if (token) {
                request.headers['X-XSRF-TOKEN'] = token;
            }

            return request;
        });
    };

    var fillCsrfFields = function (token) {
        if (!token) {
            return;
        }

        var inputs = document.querySelectorAll(
            '.opblock tr[data-param-name="X-XSRF-TOKEN"][data-param-in="header"] input'
        );

        if (inputs.length === 0) {
            return;
        }

        var valueSetter = Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            'value'
        ).set;

        for (var i = 0; i < inputs.length; i += 1) {
            var input = inputs[i];

            if (input.value === token) {
                continue;
            }

            valueSetter.call(input, token);
            input.dispatchEvent(new Event('input', { bubbles: true }));
        }
    };

    var fillCsrfFieldsFromCookie = function () {
        fillCsrfFields(readCookie('XSRF-TOKEN'));
    };

    var annotateSwagger = function () {
        var serverSelect = document.querySelector('#swagger-ui .servers select');

        if (serverSelect && !serverSelect.hasAttribute('aria-label')) {
            serverSelect.setAttribute('aria-label', 'API server');
        }

        fillCsrfFieldsFromCookie();
    };

    var swaggerRoot = document.getElementById('swagger-ui');

    if (swaggerRoot) {
        swaggerRoot.addEventListener('click', function (event) {
            var target = event.target instanceof Element
                ? event.target.closest('.try-out__btn')
                : null;

            if (!target) {
                return;
            }

            window.setTimeout(fillCsrfFieldsFromCookie, 0);
        });
    }

    window.ui = window.SwaggerUIBundle({
        url: '/docs/openapi.yaml',
        dom_id: '#swagger-ui',
        deepLinking: true,
        displayRequestDuration: true,
        docExpansion: 'list',
        defaultModelsExpandDepth: 1,
        filter: true,
        presets: [window.SwaggerUIBundle.presets.apis],
        layout: 'BaseLayout',
        withCredentials: true,
        requestInterceptor: requestInterceptor,
        onComplete: annotateSwagger
    });
});
