<?php

declare(strict_types=1);

use App\Enums\OrderStatus;
use App\Models\Cart;
use App\Models\CartItem;
use App\Models\Category;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Symfony\Component\HttpFoundation\Cookie;
use Symfony\Component\HttpFoundation\Response;
use Tests\Support\OpenApi;

uses(RefreshDatabase::class);

beforeEach(function (): void {
    $this->seed(DatabaseSeeder::class);
});

function seedUserByEmail(string $email): User
{
    return User::query()->where('email', $email)->firstOrFail();
}

/**
 * @template TResponse of Response
 *
 * @param  TestResponse<TResponse>  $response
 */
function expectDocumentedResponse(TestResponse $response, string $operationId, int $status): void
{
    $response->assertStatus($status);
    $data = $response->json();

    if (! is_array($data)) {
        throw new RuntimeException("Expected a JSON body for {$operationId}.");
    }

    $errors = OpenApi::instance()->responseErrors($operationId, (string) $status, $data);
    expect(implode(PHP_EOL, $errors))->toBe('');
}

/**
 * @template TResponse of Response
 *
 * @param  TestResponse<TResponse>  $response
 */
function expectDocumentedError(TestResponse $response, int $status, string $code): void
{
    $response->assertStatus($status)
        ->assertJsonPath('code', $code)
        ->assertJsonMissingPath('data');

    $data = $response->json();

    if (! is_array($data)) {
        throw new RuntimeException('Expected a JSON error body.');
    }

    expect($data['message'] ?? null)->toBeString()->not->toBe('');

    $errors = OpenApi::instance()->validateSchema('ErrorEnvelope', $data);
    expect(implode(PHP_EOL, $errors))->toBe('');
}

it('matches documented responses for health, csrf, and public catalog endpoints', function (): void {
    $this->get('/up')->assertOk();

    $csrf = $this->get('/sanctum/csrf-cookie');
    $csrf->assertNoContent();
    $cookieNames = array_map(
        static fn (Cookie $cookie): string => $cookie->getName(),
        $csrf->headers->getCookies(),
    );
    expect($cookieNames)->toContain('XSRF-TOKEN')->toContain('veyra-session');

    expectDocumentedResponse($this->getJson('/api/v1/categories'), 'listCategories', 200);
    expectDocumentedResponse($this->getJson('/api/v1/products'), 'listProducts', 200);

    $product = Product::query()->where('is_active', true)->firstOrFail();
    expectDocumentedResponse($this->getJson("/api/v1/products/{$product->slug}"), 'getProduct', 200);
});

it('matches documented responses for login, me, logout, and registration', function (): void {
    $customer = seedUserByEmail('customer@veyra.test');

    $login = $this->fromSpa()->postJson('/api/v1/auth/login', [
        'email' => 'customer@veyra.test',
        'password' => 'password',
    ]);
    expectDocumentedResponse($login, 'login', 200);

    $this->fromSpa()->postJson('/api/v1/auth/logout')->assertNoContent();

    $this->app['auth']->forgetGuards();

    expectDocumentedResponse(
        $this->loginAs($customer)->fromSpa()->getJson('/api/v1/auth/me'),
        'getCurrentUser',
        200,
    );

    $register = $this->fromSpa()->postJson('/api/v1/auth/register', [
        'name' => 'Contract Tester',
        'email' => 'contract@example.com',
        'password' => 'secret-pass-1',
        'password_confirmation' => 'secret-pass-1',
    ]);
    expectDocumentedResponse($register, 'register', 201);
});

it('matches documented responses for cart operations', function (): void {
    $customer = seedUserByEmail('customer@veyra.test');
    $cart = Cart::query()->where('user_id', $customer->id)->firstOrFail();
    $lamp = Product::query()->where('sku', 'VEY-LGT-001')->firstOrFail();
    $tote = Product::query()->where('sku', 'VEY-ACC-001')->firstOrFail();
    $notebook = Product::query()->where('sku', 'VEY-WRK-001')->firstOrFail();
    $lampItem = CartItem::query()->where('cart_id', $cart->id)->where('product_id', $lamp->id)->firstOrFail();
    $toteItem = CartItem::query()->where('cart_id', $cart->id)->where('product_id', $tote->id)->firstOrFail();

    expectDocumentedResponse(
        $this->loginAs($customer)->fromSpa()->getJson('/api/v1/cart'),
        'getCart',
        200,
    );

    expectDocumentedResponse(
        $this->loginAs($customer)->fromSpa()->postJson('/api/v1/cart/items', [
            'product_id' => $notebook->id,
            'quantity' => 2,
        ]),
        'addCartItem',
        201,
    );

    expectDocumentedResponse(
        $this->loginAs($customer)->fromSpa()->patchJson("/api/v1/cart/items/{$lampItem->id}", [
            'quantity' => 2,
        ]),
        'updateCartItem',
        200,
    );

    expectDocumentedResponse(
        $this->loginAs($customer)->fromSpa()->deleteJson("/api/v1/cart/items/{$toteItem->id}"),
        'deleteCartItem',
        200,
    );
});

it('matches documented responses for checkout and customer orders', function (): void {
    $customer = seedUserByEmail('customer@veyra.test');
    $pending = Order::query()
        ->where('user_id', $customer->id)
        ->where('status', OrderStatus::Pending)
        ->firstOrFail();

    expectDocumentedResponse(
        $this->loginAs($customer)->fromSpa()->getJson('/api/v1/orders'),
        'listOrders',
        200,
    );

    expectDocumentedResponse(
        $this->loginAs($customer)->fromSpa()->getJson("/api/v1/orders/{$pending->id}"),
        'getOrder',
        200,
    );

    expectDocumentedResponse(
        $this->loginAs($customer)->fromSpa()->postJson("/api/v1/orders/{$pending->id}/cancel", [
            'note' => 'Ordered the wrong size',
        ]),
        'cancelOrder',
        200,
    );

    expectDocumentedResponse(
        $this->loginAs($customer)->fromSpa()->postJson('/api/v1/checkout', $this->checkoutPayload()),
        'checkout',
        201,
    );
});

it('matches documented responses for admin dashboard, categories, and products', function (): void {
    Storage::fake('public');

    $admin = seedUserByEmail('admin@veyra.test');
    $lighting = Category::query()->where('slug', 'lighting')->firstOrFail();

    expectDocumentedResponse(
        $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/dashboard?period=7'),
        'getAdminDashboard',
        200,
    );

    expectDocumentedResponse(
        $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/categories'),
        'listAdminCategories',
        200,
    );

    $categoryResponse = $this->loginAs($admin)->fromSpa()->postJson('/api/v1/admin/categories', [
        'name' => 'Outdoor Living',
        'description' => 'Weather-ready pieces for balconies and gardens.',
    ]);
    expectDocumentedResponse($categoryResponse, 'createAdminCategory', 201);
    $categoryId = $categoryResponse->json('data.id');
    expect($categoryId)->toBeInt();
    $categoryId = (int) $categoryId;

    expectDocumentedResponse(
        $this->loginAs($admin)->fromSpa()->getJson("/api/v1/admin/categories/{$categoryId}"),
        'getAdminCategory',
        200,
    );

    expectDocumentedResponse(
        $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/categories/{$categoryId}", [
            'description' => 'Updated outdoor category.',
        ]),
        'updateAdminCategory',
        200,
    );

    $this->loginAs($admin)->fromSpa()
        ->deleteJson("/api/v1/admin/categories/{$categoryId}")
        ->assertNoContent();

    expectDocumentedResponse(
        $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products'),
        'listAdminProducts',
        200,
    );

    $productResponse = $this->loginAs($admin)->fromSpa()->postJson(
        '/api/v1/admin/products',
        $this->productPayload($lighting->id, [
            'name' => 'Contract Test Lamp',
            'sku' => 'vey-tst-001',
        ]),
    );
    expectDocumentedResponse($productResponse, 'createAdminProduct', 201);
    $productId = $productResponse->json('data.id');
    expect($productId)->toBeInt();
    $productId = (int) $productId;

    expectDocumentedResponse(
        $this->loginAs($admin)->fromSpa()->getJson("/api/v1/admin/products/{$productId}"),
        'getAdminProduct',
        200,
    );

    expectDocumentedResponse(
        $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/products/{$productId}", [
            'price_cents' => 11900,
            'compare_at_price_cents' => 14900,
        ]),
        'updateAdminProduct',
        200,
    );

    $imageResponse = $this->loginAs($admin)->fromSpa()->post(
        "/api/v1/admin/products/{$productId}/images",
        ['image' => $this->fakeImageUpload('contract.png'), 'alt_text' => 'Contract cover'],
        ['Accept' => 'application/json'],
    );
    expectDocumentedResponse($imageResponse, 'uploadAdminProductImage', 201);
    $image = ProductImage::query()->where('product_id', $productId)->sole();

    $this->loginAs($admin)->fromSpa()
        ->deleteJson("/api/v1/admin/products/{$productId}/images/{$image->id}")
        ->assertNoContent();

    $this->loginAs($admin)->fromSpa()
        ->deleteJson("/api/v1/admin/products/{$productId}")
        ->assertNoContent();
});

it('matches documented responses for admin orders and customers', function (): void {
    $admin = seedUserByEmail('admin@veyra.test');
    $customer = seedUserByEmail('customer@veyra.test');
    $pending = Order::query()
        ->where('user_id', $customer->id)
        ->where('status', OrderStatus::Pending)
        ->firstOrFail();

    expectDocumentedResponse(
        $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders'),
        'listAdminOrders',
        200,
    );

    expectDocumentedResponse(
        $this->loginAs($admin)->fromSpa()->getJson("/api/v1/admin/orders/{$pending->id}"),
        'getAdminOrder',
        200,
    );

    expectDocumentedResponse(
        $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/orders/{$pending->id}/status", [
            'status' => 'processing',
            'note' => 'Accepted for fulfillment',
        ]),
        'updateAdminOrderStatus',
        200,
    );

    expectDocumentedResponse(
        $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/customers'),
        'listAdminCustomers',
        200,
    );

    expectDocumentedResponse(
        $this->loginAs($admin)->fromSpa()->getJson("/api/v1/admin/customers/{$customer->id}"),
        'getAdminCustomer',
        200,
    );

    expectDocumentedResponse(
        $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/customers/{$customer->id}", [
            'is_active' => false,
        ]),
        'updateAdminCustomer',
        200,
    );
});

it('renders documented authentication, authorization, and validation errors', function (): void {
    $customer = seedUserByEmail('customer@veyra.test');

    expectDocumentedError(
        $this->fromSpa()->getJson('/api/v1/auth/me'),
        401,
        'unauthenticated',
    );

    expectDocumentedError(
        $this->loginAs($customer)->fromSpa()->getJson('/api/v1/admin/dashboard'),
        403,
        'forbidden',
    );

    $customer->is_active = false;
    $customer->save();

    expectDocumentedError(
        $this->loginAs($customer)->fromSpa()->getJson('/api/v1/auth/me'),
        403,
        'account_disabled',
    );

    expectDocumentedError(
        $this->fromSpa()->getJson('/api/v1/products/does-not-exist'),
        404,
        'not_found',
    );

    expectDocumentedError(
        $this->fromSpa()->postJson('/api/v1/auth/register', []),
        422,
        'validation_failed',
    );

    expectDocumentedError(
        $this->deleteJson('/api/v1/auth/login'),
        405,
        'method_not_allowed',
    );
});

it('renders the documented insufficient_stock conflict error', function (): void {
    $customer = seedUserByEmail('customer@veyra.test');
    $outOfStock = Product::query()->where('sku', 'VEY-HOM-003')->firstOrFail();

    expectDocumentedError(
        $this->loginAs($customer)->fromSpa()->postJson('/api/v1/cart/items', [
            'product_id' => $outOfStock->id,
            'quantity' => 1,
        ]),
        409,
        'insufficient_stock',
    );
});

it('renders the documented cart_empty conflict error', function (): void {
    $emptyUser = User::factory()->create();

    expectDocumentedError(
        $this->loginAs($emptyUser)->fromSpa()->postJson('/api/v1/checkout', $this->checkoutPayload()),
        409,
        'cart_empty',
    );
});

it('renders documented admin conflict errors', function (): void {
    Storage::fake('public');

    $admin = seedUserByEmail('admin@veyra.test');
    $customer = seedUserByEmail('customer@veyra.test');
    $delivered = Order::query()
        ->where('user_id', $customer->id)
        ->where('status', OrderStatus::Delivered)
        ->firstOrFail();
    $lighting = Category::query()->where('slug', 'lighting')->firstOrFail();

    expectDocumentedError(
        $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/orders/{$delivered->id}/status", [
            'status' => 'cancelled',
            'note' => 'Cannot cancel a delivered order',
        ]),
        409,
        'invalid_order_transition',
    );

    expectDocumentedError(
        $this->loginAs($admin)->fromSpa()->deleteJson("/api/v1/admin/categories/{$lighting->id}"),
        409,
        'category_in_use',
    );

    $product = Product::factory()->create();
    ProductImage::factory()->count(5)->create(['product_id' => $product->id]);

    expectDocumentedError(
        $this->loginAs($admin)->fromSpa()->post(
            "/api/v1/admin/products/{$product->id}/images",
            ['image' => $this->fakeImageUpload('sixth.png')],
            ['Accept' => 'application/json'],
        ),
        409,
        'image_limit_reached',
    );
});

it('renders documented throttling, csrf, and server errors', function (): void {
    for ($attempt = 0; $attempt < 5; $attempt++) {
        $this->fromSpa()->postJson('/api/v1/auth/login', [
            'email' => 'customer@veyra.test',
            'password' => 'wrong-password',
        ])->assertUnprocessable();
    }

    $throttled = $this->fromSpa()->postJson('/api/v1/auth/login', [
        'email' => 'customer@veyra.test',
        'password' => 'password',
    ]);
    expectDocumentedError($throttled, 429, 'too_many_requests');
    $throttled->assertHeader('Retry-After');

    $request = Request::create('/api/v1/auth/login', 'POST', server: ['HTTP_ACCEPT' => 'application/json']);
    $response = app(ExceptionHandler::class)->render($request, new TokenMismatchException);
    expect($response->getStatusCode())->toBe(419);

    $data = json_decode((string) $response->getContent(), true, 512, JSON_THROW_ON_ERROR);
    expect($data)->toBeArray();

    if (! is_array($data)) {
        throw new RuntimeException('Expected a JSON csrf error body.');
    }

    expect($data['code'] ?? null)->toBe('csrf_token_mismatch');
    expect(array_key_exists('data', $data))->toBeFalse();
    expect(implode(PHP_EOL, OpenApi::instance()->validateSchema('ErrorEnvelope', $data)))->toBe('');

    Route::middleware('api')->get('/api/v1/_contract_boom', static function (): never {
        throw new RuntimeException('Sensitive internal detail');
    });

    $serverError = $this->getJson('/api/v1/_contract_boom');
    expectDocumentedError($serverError, 500, 'server_error');
    expect((string) $serverError->getContent())->not->toContain('Sensitive internal detail');
});
