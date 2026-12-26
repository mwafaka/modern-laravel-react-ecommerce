<?php

declare(strict_types=1);

use App\Exceptions\BusinessException;
use App\Http\Middleware\EnsureAccountIsActive;
use App\Http\Middleware\EnsureUserIsAdmin;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        apiPrefix: 'api/v1',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Treat requests from the configured Sanctum stateful domains as
        // first-party SPA requests using session cookies instead of tokens.
        $middleware->statefulApi();

        // This is an API-only application: there is no server-rendered login
        // screen to redirect guests to. Returning null lets the exception
        // handler render the JSON 401 envelope for every unauthenticated
        // request, even when the client omitted an Accept: application/json
        // header.
        $middleware->redirectGuestsTo(fn (): ?string => null);

        $middleware->alias([
            'active' => EnsureAccountIsActive::class,
            'admin' => EnsureUserIsAdmin::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $wantsEnvelope = static fn (Request $request): bool => $request->is('api/*') || $request->expectsJson();

        $exceptions->shouldRenderJsonWhen(
            static fn (Request $request): bool => $request->is('api/*') || $request->expectsJson(),
        );

        // Errors are expected control flow for business conflicts and are
        // rendered into the API envelope below; they should not pollute logs.
        $exceptions->dontReport([BusinessException::class]);

        /**
         * Build the standard error envelope:
         * { "message": "...", "code": "...", "errors": { ... } }
         *
         * @param  array<string, list<string>>  $errors
         * @param  array<string, string|list<string>>  $headers
         */
        $envelope = static function (
            string $message,
            string $code,
            int $status,
            array $errors = [],
            array $headers = [],
        ): JsonResponse {
            $payload = [
                'message' => $message,
                'code' => $code,
            ];

            if ($errors !== []) {
                $payload['errors'] = $errors;
            }

            return response()->json($payload, $status, $headers);
        };

        $exceptions->render(function (ValidationException $e, Request $request) use ($envelope, $wantsEnvelope): ?JsonResponse {
            if (! $wantsEnvelope($request)) {
                return null;
            }

            return $envelope('The given data was invalid.', 'validation_failed', $e->status, $e->errors());
        });

        $exceptions->render(function (AuthenticationException $e, Request $request) use ($envelope, $wantsEnvelope): ?JsonResponse {
            if (! $wantsEnvelope($request)) {
                return null;
            }

            return $envelope('Unauthenticated.', 'unauthenticated', 401);
        });

        $exceptions->render(function (HttpExceptionInterface $e, Request $request) use ($envelope, $wantsEnvelope): ?JsonResponse {
            if (! $wantsEnvelope($request)) {
                return null;
            }

            $status = $e->getStatusCode();

            if ($e instanceof NotFoundHttpException) {
                [$message, $code] = ['The requested resource was not found.', 'not_found'];
            } elseif ($e instanceof MethodNotAllowedHttpException) {
                [$message, $code] = ['The HTTP method is not supported for this route.', 'method_not_allowed'];
            } else {
                [$message, $code] = match ($status) {
                    401 => ['Unauthenticated.', 'unauthenticated'],
                    403 => ['This action is unauthorized.', 'forbidden'],
                    404 => ['The requested resource was not found.', 'not_found'],
                    405 => ['The HTTP method is not supported for this route.', 'method_not_allowed'],
                    419 => ['Your session has expired. Please refresh the page and try again.', 'csrf_token_mismatch'],
                    429 => ['Too many requests. Please try again later.', 'too_many_requests'],
                    default => $status >= 500
                        ? ['Something went wrong. Please try again later.', 'server_error']
                        : [$e->getMessage() ?: 'The request could not be completed.', 'http_error'],
                };
            }

            return $envelope($message, $code, $status, [], $e->getHeaders());
        });

        $exceptions->render(function (Throwable $e, Request $request) use ($envelope, $wantsEnvelope): ?JsonResponse {
            if (! $wantsEnvelope($request) || $e instanceof HttpResponseException) {
                return null;
            }

            // Details are logged by the framework, never returned to clients.
            return $envelope('Something went wrong. Please try again later.', 'server_error', 500);
        });
    })
    ->withCommands()
    ->create();
