<?php

declare(strict_types=1);

use App\Models\Cart;
use App\Models\CartItem;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

it('lists all products for admins with search, category, status, stock, sort, and pagination filters', function (): void {
    $admin = User::factory()->admin()->create();
    $lighting = Category::factory()->create(['name' => 'Lighting']);
    $home = Category::factory()->create(['name' => 'Home']);

    $active = Product::factory()->create([
        'category_id' => $lighting->id,
        'name' => 'Aria Desk Lamp',
        'sku' => 'VEY-LGT-001',
        'price_cents' => 5000,
        'stock_quantity' => 50,
    ]);
    $inactive = Product::factory()->inactive()->create([
        'category_id' => $lighting->id,
        'name' => 'Retired Sconce',
        'sku' => 'VEY-LGT-900',
        'price_cents' => 3000,
        'stock_quantity' => 12,
    ]);
    $low = Product::factory()->lowStock()->create([
        'category_id' => $home->id,
        'name' => 'Linen Throw',
        'sku' => 'VEY-HOM-004',
        'price_cents' => 8000,
        'stock_quantity' => 3,
    ]);
    $out = Product::factory()->outOfStock()->create([
        'category_id' => $home->id,
        'name' => 'Glass Vase',
        'sku' => 'VEY-HOM-007',
        'price_cents' => 8000,
        'stock_quantity' => 0,
    ]);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products')
        ->assertOk()
        ->assertJsonPath('meta.total', 4)
        ->assertJsonPath('meta.per_page', 20)
        ->assertJsonCount(4, 'data')
        ->assertJsonStructure([
            'data' => [[
                'id', 'name', 'slug', 'sku', 'description', 'price_cents', 'compare_at_price_cents',
                'discount_percentage', 'currency', 'stock_quantity', 'in_stock', 'is_active',
                'is_featured', 'category' => ['id', 'name', 'slug'], 'images', 'primary_image_url',
                'created_at', 'updated_at',
            ]],
        ]);

    // Search matches name or SKU.
    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products?search=aria')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $active->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products?search=VEY-HOM-007')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $out->id);

    // Category filter.
    $this->loginAs($admin)->fromSpa()->getJson("/api/v1/admin/products?category_id={$lighting->id}")
        ->assertOk()
        ->assertJsonPath('meta.total', 2);

    // Status filter defaults to all.
    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products?status=all')
        ->assertOk()
        ->assertJsonPath('meta.total', 4);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products?status=active')
        ->assertOk()
        ->assertJsonPath('meta.total', 3);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products?status=inactive')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $inactive->id)
        ->assertJsonPath('data.0.in_stock', true);

    // Low stock includes out-of-stock because 0 <= threshold (5).
    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products?stock=low')
        ->assertOk()
        ->assertJsonPath('meta.total', 2);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products?stock=out')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $out->id)
        ->assertJsonPath('data.0.in_stock', false);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products?status=active&stock=low')
        ->assertOk()
        ->assertJsonPath('meta.total', 2);

    // Stock sort puts out-of-stock first, then low, then healthy stock.
    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products?sort=stock_asc')
        ->assertOk()
        ->assertJsonPath('data.0.id', $out->id)
        ->assertJsonPath('data.1.id', $low->id)
        ->assertJsonPath('data.2.id', $inactive->id)
        ->assertJsonPath('data.3.id', $active->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products?sort=stock_desc')
        ->assertOk()
        ->assertJsonPath('data.0.id', $active->id)
        ->assertJsonPath('data.3.id', $out->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products?sort=price_asc')
        ->assertOk()
        ->assertJsonPath('data.0.id', $inactive->id)
        ->assertJsonPath('data.1.id', $active->id)
        ->assertJsonPath('data.2.id', $low->id)
        ->assertJsonPath('data.3.id', $out->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products?sort=name_asc')
        ->assertOk()
        ->assertJsonPath('data.0.id', $active->id)
        ->assertJsonPath('data.3.id', $inactive->id)
        ->assertJsonPath('data.2.id', $low->id)
        ->assertJsonPath('data.1.id', $out->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products?per_page=2&page=2')
        ->assertOk()
        ->assertJsonPath('meta.per_page', 2)
        ->assertJsonPath('meta.current_page', 2)
        ->assertJsonCount(2, 'data');
});

it('rejects invalid admin product list query parameters', function (string $query, string $field): void {
    $admin = User::factory()->admin()->create();

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products?'.$query)
        ->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonValidationErrors([$field]);
})->with([
    'unknown status' => ['status=archived', 'status'],
    'unknown stock' => ['stock=plenty', 'stock'],
    'unknown sort' => ['sort=popular', 'sort'],
    'missing category' => ['category_id=999999', 'category_id'],
    'non-integer category' => ['category_id=abc', 'category_id'],
    'per_page above max' => ['per_page=101', 'per_page'],
    'per_page below min' => ['per_page=0', 'per_page'],
    'page below min' => ['page=0', 'page'],
    'search too long' => ['search='.str_repeat('a', 101), 'search'],
]);

it('creates a product with normalized name and SKU, generated slug, and defaults', function (): void {
    $admin = User::factory()->admin()->create();
    $category = Category::factory()->create(['name' => 'Lighting']);

    $response = $this->loginAs($admin)->fromSpa()->postJson('/api/v1/admin/products', [
        'category_id' => $category->id,
        'name' => '  Aria Desk Lamp  ',
        'sku' => '  vey-lgt-001  ',
        'description' => 'A softly diffused task light for focused work.',
        'price_cents' => 12900,
        'compare_at_price_cents' => 15900,
        'stock_quantity' => 24,
        // Client-supplied slug, totals, and timestamps must be ignored.
        'slug' => 'client-slug',
    ]);

    $response->assertCreated()
        ->assertJsonPath('data.name', 'Aria Desk Lamp')
        ->assertJsonPath('data.slug', 'aria-desk-lamp')
        ->assertJsonPath('data.sku', 'VEY-LGT-001')
        ->assertJsonPath('data.price_cents', 12900)
        ->assertJsonPath('data.compare_at_price_cents', 15900)
        ->assertJsonPath('data.discount_percentage', 19)
        ->assertJsonPath('data.currency', 'USD')
        ->assertJsonPath('data.stock_quantity', 24)
        ->assertJsonPath('data.in_stock', true)
        ->assertJsonPath('data.is_active', true)
        ->assertJsonPath('data.is_featured', false)
        ->assertJsonPath('data.category.id', $category->id)
        ->assertJsonPath('data.category.slug', $category->slug)
        ->assertJsonPath('data.images', [])
        ->assertJsonPath('data.primary_image_url', null)
        ->assertJsonStructure([
            'data' => ['id', 'created_at', 'updated_at'],
        ]);

    $product = Product::query()->sole();
    expect($product->slug)->toBe('aria-desk-lamp');
    expect($product->sku)->toBe('VEY-LGT-001');

    $inactive = $this->loginAs($admin)->fromSpa()->postJson('/api/v1/admin/products', $this->productPayload($category->id, [
        'name' => 'Aria Desk Lamp',
        'sku' => 'VEY-LGT-002',
        'compare_at_price_cents' => null,
        'is_active' => false,
        'is_featured' => true,
    ]));

    $inactive->assertCreated()
        ->assertJsonPath('data.slug', 'aria-desk-lamp-2')
        ->assertJsonPath('data.is_active', false)
        ->assertJsonPath('data.is_featured', true)
        ->assertJsonPath('data.compare_at_price_cents', null)
        ->assertJsonPath('data.discount_percentage', null);
});

it('validates admin product creation fields', function (): void {
    $admin = User::factory()->admin()->create();
    $category = Category::factory()->create();
    Product::factory()->create(['sku' => 'VEY-LGT-001']);

    $this->loginAs($admin)->fromSpa()->postJson('/api/v1/admin/products', [])
        ->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonPath('message', 'The given data was invalid.')
        ->assertJsonValidationErrors([
            'category_id', 'name', 'sku', 'description', 'price_cents', 'stock_quantity',
        ]);

    expect(Product::query()->count())->toBe(1);

    $invalidPayloads = [
        'missing category' => [$this->productPayload($category->id, ['category_id' => 999999]), 'category_id'],
        'non-integer category' => [$this->productPayload($category->id, ['category_id' => 'lighting']), 'category_id'],
        'name too long' => [$this->productPayload($category->id, ['name' => str_repeat('n', 161)]), 'name'],
        'blank name' => [$this->productPayload($category->id, ['name' => '   ']), 'name'],
        'duplicate sku after uppercase normalization' => [$this->productPayload($category->id, ['sku' => 'vey-lgt-001']), 'sku'],
        'sku with invalid characters' => [$this->productPayload($category->id, ['sku' => 'VEY LGT/001']), 'sku'],
        'sku too long' => [$this->productPayload($category->id, ['sku' => str_repeat('A', 65)]), 'sku'],
        'description too long' => [$this->productPayload($category->id, ['description' => str_repeat('d', 20001)]), 'description'],
        'zero price' => [$this->productPayload($category->id, ['price_cents' => 0]), 'price_cents'],
        'negative price' => [$this->productPayload($category->id, ['price_cents' => -100]), 'price_cents'],
        'price above max' => [$this->productPayload($category->id, ['price_cents' => 100000001]), 'price_cents'],
        'non-integer price' => [$this->productPayload($category->id, ['price_cents' => '12.50']), 'price_cents'],
        'zero compare-at price' => [$this->productPayload($category->id, ['compare_at_price_cents' => 0]), 'compare_at_price_cents'],
        'compare-at below price' => [$this->productPayload($category->id, ['price_cents' => 10000, 'compare_at_price_cents' => 9999]), 'compare_at_price_cents'],
        'negative stock' => [$this->productPayload($category->id, ['stock_quantity' => -1]), 'stock_quantity'],
        'stock above max' => [$this->productPayload($category->id, ['stock_quantity' => 1000001]), 'stock_quantity'],
        'non-boolean is_active' => [$this->productPayload($category->id, ['is_active' => 'maybe']), 'is_active'],
        'non-boolean is_featured' => [$this->productPayload($category->id, ['is_featured' => 'sometimes']), 'is_featured'],
    ];

    foreach ($invalidPayloads as [$payload, $field]) {
        $this->loginAs($admin)->fromSpa()->postJson('/api/v1/admin/products', $payload)
            ->assertUnprocessable()
            ->assertJsonValidationErrors([$field]);
    }

    expect(Product::query()->count())->toBe(1);
});

it('shows any product to admins and returns 404 for unknown products', function (): void {
    $admin = User::factory()->admin()->create();
    $inactive = Product::factory()->inactive()->create(['name' => 'Retired Sconce', 'slug' => 'retired-sconce']);

    $this->loginAs($admin)->fromSpa()->getJson("/api/v1/admin/products/{$inactive->id}")
        ->assertOk()
        ->assertJsonPath('data.id', $inactive->id)
        ->assertJsonPath('data.slug', 'retired-sconce')
        ->assertJsonPath('data.is_active', false);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products/999999')
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');
});

it('updates product fields partially while keeping the slug immutable and enforcing effective price rules', function (): void {
    $admin = User::factory()->admin()->create();
    $category = Category::factory()->create();
    $other = Product::factory()->create(['sku' => 'VEY-OTHER-001']);
    $product = Product::factory()->create([
        'category_id' => $category->id,
        'name' => 'Aria Desk Lamp',
        'slug' => 'aria-desk-lamp',
        'sku' => 'VEY-LGT-001',
        'price_cents' => 5000,
        'compare_at_price_cents' => 8000,
        'stock_quantity' => 10,
    ]);

    // A partial update changes only the supplied field and never the slug.
    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/products/{$product->id}", [
        'name' => '  Aria Task Lamp  ',
        'stock_quantity' => 42,
        'slug' => 'hijacked-slug',
    ])
        ->assertOk()
        ->assertJsonPath('data.name', 'Aria Task Lamp')
        ->assertJsonPath('data.slug', 'aria-desk-lamp')
        ->assertJsonPath('data.stock_quantity', 42)
        ->assertJsonPath('data.sku', 'VEY-LGT-001')
        ->assertJsonPath('data.price_cents', 5000)
        ->assertJsonPath('data.compare_at_price_cents', 8000)
        ->assertJsonPath('data.is_active', true);

    // Updating SKU normalizes case and ignores the product's own row for uniqueness.
    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/products/{$product->id}", [
        'sku' => '  vey-lgt-001 ',
    ])
        ->assertOk()
        ->assertJsonPath('data.sku', 'VEY-LGT-001');

    // A duplicate SKU belonging to another product is rejected.
    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/products/{$product->id}", [
        'sku' => 'vey-other-001',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['sku']);

    // Raising the price above the existing compare-at price is rejected.
    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/products/{$product->id}", [
        'price_cents' => 9000,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['compare_at_price_cents']);

    // Lowering the compare-at price below the existing price is rejected.
    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/products/{$product->id}", [
        'compare_at_price_cents' => 4000,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['compare_at_price_cents']);

    // Temporarily clear inactive status while keeping bulk data stable.
    $product->refresh();
    expect($product->price_cents)->toBe(5000);
    expect($product->compare_at_price_cents)->toBe(8000);

    // Raising both together is valid, and equal values clear the discount.
    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/products/{$product->id}", [
        'price_cents' => 9000,
        'compare_at_price_cents' => 12000,
    ])
        ->assertOk()
        ->assertJsonPath('data.price_cents', 9000)
        ->assertJsonPath('data.compare_at_price_cents', 12000)
        ->assertJsonPath('data.discount_percentage', 25);

    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/products/{$product->id}", [
        'compare_at_price_cents' => 9000,
    ])
        ->assertOk()
        ->assertJsonPath('data.compare_at_price_cents', 9000)
        ->assertJsonPath('data.discount_percentage', null);

    // Null clears compare-at price and deactivating works.
    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/products/{$product->id}", [
        'compare_at_price_cents' => null,
        'is_active' => false,
        'is_featured' => true,
        'category_id' => $category->id,
        'description' => 'Updated copy.',
    ])
        ->assertOk()
        ->assertJsonPath('data.compare_at_price_cents', null)
        ->assertJsonPath('data.is_active', false)
        ->assertJsonPath('data.is_featured', true)
        ->assertJsonPath('data.description', 'Updated copy.');

    // Invalid individual fields.
    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/products/{$product->id}", ['name' => ''])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['name']);

    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/products/{$product->id}", ['stock_quantity' => -1])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['stock_quantity']);

    $this->loginAs($admin)->fromSpa()->patchJson('/api/v1/admin/products/999999', ['name' => 'Ghost'])
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');

    expect($product->fresh()?->slug)->toBe('aria-desk-lamp');
    expect($other->fresh()?->sku)->toBe('VEY-OTHER-001');
});

it('deletes a product, its images and files, and cart lines while keeping order snapshots', function (): void {
    Storage::fake('public');

    $admin = User::factory()->admin()->create();
    $customer = User::factory()->create();
    $product = Product::factory()->create(['name' => 'Aria Desk Lamp', 'sku' => 'VEY-LGT-001']);

    Storage::disk('public')->put('products/cover.png', 'cover-bytes');
    Storage::disk('public')->put('products/second.png', 'second-bytes');

    ProductImage::factory()->create(['product_id' => $product->id, 'path' => 'products/cover.png', 'sort_order' => 0]);
    ProductImage::factory()->create(['product_id' => $product->id, 'path' => 'products/second.png', 'sort_order' => 1]);

    $cart = Cart::factory()->create(['user_id' => $customer->id]);
    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $product->id, 'quantity' => 2]);

    $order = Order::factory()->create(['user_id' => $customer->id]);
    $orderItem = OrderItem::factory()->create([
        'order_id' => $order->id,
        'product_id' => $product->id,
        'product_name' => 'Aria Desk Lamp',
        'product_sku' => 'VEY-LGT-001',
        'product_image' => 'products/cover.png',
        'unit_price_cents' => 12900,
        'quantity' => 2,
        'line_total_cents' => 25800,
    ]);

    $this->loginAs($admin)->fromSpa()->deleteJson("/api/v1/admin/products/{$product->id}")
        ->assertNoContent();

    expect(Product::query()->find($product->id))->toBeNull();
    expect(ProductImage::query()->where('product_id', $product->id)->count())->toBe(0);
    expect(CartItem::query()->where('product_id', $product->id)->count())->toBe(0);
    Storage::disk('public')->assertMissing('products/cover.png');
    Storage::disk('public')->assertMissing('products/second.png');

    $orderItem->refresh();
    expect($orderItem->product_id)->toBeNull();
    expect($orderItem->product_name)->toBe('Aria Desk Lamp');
    expect($orderItem->product_sku)->toBe('VEY-LGT-001');
    expect($orderItem->product_image)->toBe('products/cover.png');
    expect(Order::query()->find($order->id))->not->toBeNull();

    $this->loginAs($admin)->fromSpa()->deleteJson("/api/v1/admin/products/{$product->id}")
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');
});

it('uploads PNG, JPEG, and WebP product images with generated filenames and appended sort order', function (): void {
    Storage::fake('public');

    $admin = User::factory()->admin()->create();
    $product = Product::factory()->create();

    $png = $this->fakeImageUpload('client-original.png', 20, 10, 'image/png');

    $response = $this->loginAs($admin)->fromSpa()->post(
        "/api/v1/admin/products/{$product->id}/images",
        ['image' => $png, 'alt_text' => '  On a walnut desk  '],
        ['Accept' => 'application/json'],
    );

    $response->assertCreated()
        ->assertJsonPath('data.alt_text', 'On a walnut desk')
        ->assertJsonPath('data.sort_order', 0)
        ->assertJsonStructure(['data' => ['id', 'url', 'alt_text', 'sort_order']]);

    $first = ProductImage::query()->sole();
    expect($first->path)->toMatch('#^products/[0-9a-z]{26}\.png$#');
    expect($first->path)->not->toContain('client-original');
    expect($response->json('data.url'))->toBe('/storage/'.$first->path);
    Storage::disk('public')->assertExists($first->path);

    $jpeg = $this->fakeImageUpload('photo.jpg', 1, 1, 'image/jpeg');
    $this->loginAs($admin)->fromSpa()->post(
        "/api/v1/admin/products/{$product->id}/images",
        ['image' => $jpeg, 'alt_text' => '   '],
        ['Accept' => 'application/json'],
    )
        ->assertCreated()
        ->assertJsonPath('data.alt_text', null)
        ->assertJsonPath('data.sort_order', 1);

    $webp = $this->fakeImageUpload('photo.webp', 1, 1, 'image/webp');
    $this->loginAs($admin)->fromSpa()->post(
        "/api/v1/admin/products/{$product->id}/images",
        ['image' => $webp],
        ['Accept' => 'application/json'],
    )
        ->assertCreated()
        ->assertJsonPath('data.sort_order', 2);

    $images = $product->images()->get();
    expect($images)->toHaveCount(3);
    expect($images[0]->path)->toEndWith('.png');
    expect($images[1]->path)->toEndWith('.jpg');
    expect($images[2]->path)->toEndWith('.webp');

    foreach ($images as $image) {
        Storage::disk('public')->assertExists($image->path);
    }

    $this->loginAs($admin)->fromSpa()->getJson("/api/v1/admin/products/{$product->id}")
        ->assertOk()
        ->assertJsonPath('data.primary_image_url', '/storage/'.$images[0]->path)
        ->assertJsonCount(3, 'data.images')
        ->assertJsonPath('data.images.0.url', '/storage/'.$images[0]->path)
        ->assertJsonPath('data.images.2.sort_order', 2);
});

it('rejects invalid product image uploads', function (): void {
    Storage::fake('public');

    $admin = User::factory()->admin()->create();
    $product = Product::factory()->create();
    $uri = "/api/v1/admin/products/{$product->id}/images";

    $this->loginAs($admin)->fromSpa()->post($uri, [], ['Accept' => 'application/json'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['image']);

    $this->loginAs($admin)->fromSpa()->post($uri, [
        'image' => UploadedFile::fake()->create('notes.txt', 1, 'text/plain'),
    ], ['Accept' => 'application/json'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['image']);

    $this->loginAs($admin)->fromSpa()->post($uri, [
        'image' => UploadedFile::fake()->createWithContent(
            'vector.svg',
            '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>',
        ),
    ], ['Accept' => 'application/json'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['image']);

    $this->loginAs($admin)->fromSpa()->post($uri, [
        'image' => UploadedFile::fake()->createWithContent('fake.png', 'not really an image'),
    ], ['Accept' => 'application/json'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['image']);

    // Files larger than 2048 KB are rejected.
    $this->loginAs($admin)->fromSpa()->post($uri, [
        'image' => $this->fakeImageUpload('huge.png', 10, 10, 'image/png', 2_100_000),
    ], ['Accept' => 'application/json'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['image']);

    // Images wider or taller than 4000 pixels are rejected.
    $this->loginAs($admin)->fromSpa()->post($uri, [
        'image' => $this->fakeImageUpload('wide.png', 4001, 10, 'image/png'),
    ], ['Accept' => 'application/json'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['image']);

    $this->loginAs($admin)->fromSpa()->post($uri, [
        'image' => $this->fakeImageUpload('tall.png', 10, 4001, 'image/png'),
    ], ['Accept' => 'application/json'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['image']);

    // Alt text is limited to 150 characters.
    $this->loginAs($admin)->fromSpa()->post($uri, [
        'image' => $this->fakeImageUpload('ok.png'),
        'alt_text' => str_repeat('a', 151),
    ], ['Accept' => 'application/json'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['alt_text']);

    expect(ProductImage::query()->count())->toBe(0);
    expect(Storage::disk('public')->allFiles('products'))->toBe([]);

    $this->loginAs($admin)->fromSpa()->post('/api/v1/admin/products/999999/images', [
        'image' => $this->fakeImageUpload('ok.png'),
    ], ['Accept' => 'application/json'])
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');
});

it('enforces the five-image limit per product', function (): void {
    Storage::fake('public');

    $admin = User::factory()->admin()->create();
    $product = Product::factory()->create();

    for ($index = 0; $index < 5; $index++) {
        $this->loginAs($admin)->fromSpa()->post(
            "/api/v1/admin/products/{$product->id}/images",
            ['image' => $this->fakeImageUpload("image-{$index}.png")],
            ['Accept' => 'application/json'],
        )
            ->assertCreated()
            ->assertJsonPath('data.sort_order', $index);
    }

    $this->loginAs($admin)->fromSpa()->post(
        "/api/v1/admin/products/{$product->id}/images",
        ['image' => $this->fakeImageUpload('sixth.png')],
        ['Accept' => 'application/json'],
    )
        ->assertStatus(409)
        ->assertJsonPath('code', 'image_limit_reached')
        ->assertJsonPath('message', 'A product may have at most 5 images.')
        ->assertJsonMissingPath('data');

    expect(ProductImage::query()->where('product_id', $product->id)->count())->toBe(5);
    expect(Storage::disk('public')->allFiles('products'))->toHaveCount(5);
});

it('deletes a product image row and file, promotes the next cover, and scopes images to their product', function (): void {
    Storage::fake('public');

    $admin = User::factory()->admin()->create();
    $product = Product::factory()->create();
    $otherProduct = Product::factory()->create();

    Storage::disk('public')->put('products/cover.png', 'cover');
    Storage::disk('public')->put('products/second.png', 'second');
    Storage::disk('public')->put('products/other.png', 'other');

    $cover = ProductImage::factory()->create([
        'product_id' => $product->id,
        'path' => 'products/cover.png',
        'sort_order' => 0,
    ]);
    $second = ProductImage::factory()->create([
        'product_id' => $product->id,
        'path' => 'products/second.png',
        'sort_order' => 1,
    ]);
    $other = ProductImage::factory()->create([
        'product_id' => $otherProduct->id,
        'path' => 'products/other.png',
        'sort_order' => 0,
    ]);

    // An image id that belongs to another product is out of scope.
    $this->loginAs($admin)->fromSpa()->deleteJson("/api/v1/admin/products/{$product->id}/images/{$other->id}")
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');

    expect(ProductImage::query()->find($other->id))->not->toBeNull();
    Storage::disk('public')->assertExists('products/other.png');

    // Deleting the cover promotes the second image.
    $this->loginAs($admin)->fromSpa()->deleteJson("/api/v1/admin/products/{$product->id}/images/{$cover->id}")
        ->assertNoContent();

    expect(ProductImage::query()->find($cover->id))->toBeNull();
    Storage::disk('public')->assertMissing('products/cover.png');
    Storage::disk('public')->assertExists('products/second.png');

    $this->loginAs($admin)->fromSpa()->getJson("/api/v1/admin/products/{$product->id}")
        ->assertOk()
        ->assertJsonPath('data.primary_image_url', '/storage/products/second.png')
        ->assertJsonCount(1, 'data.images')
        ->assertJsonPath('data.images.0.id', $second->id);

    // Deleting the final image leaves the product without a cover.
    $this->loginAs($admin)->fromSpa()->deleteJson("/api/v1/admin/products/{$product->id}/images/{$second->id}")
        ->assertNoContent();

    $this->loginAs($admin)->fromSpa()->getJson("/api/v1/admin/products/{$product->id}")
        ->assertOk()
        ->assertJsonPath('data.primary_image_url', null)
        ->assertJsonCount(0, 'data.images');

    Storage::disk('public')->assertMissing('products/second.png');

    $this->loginAs($admin)->fromSpa()->deleteJson("/api/v1/admin/products/{$product->id}/images/{$second->id}")
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');
});
