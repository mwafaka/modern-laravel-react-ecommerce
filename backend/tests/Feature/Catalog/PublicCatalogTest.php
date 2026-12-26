<?php

declare(strict_types=1);

use App\Models\Category;
use App\Models\Product;
use App\Models\ProductImage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

it('lists active products with the default pagination envelope', function (): void {
    Product::factory()->count(3)->inactive()->create();
    Product::factory()->count(15)->create();

    $this->getJson('/api/v1/products')
        ->assertOk()
        ->assertJsonStructure([
            'data' => [[
                'id', 'name', 'slug', 'sku', 'description', 'price_cents', 'compare_at_price_cents',
                'discount_percentage', 'currency', 'stock_quantity', 'in_stock', 'is_active',
                'is_featured', 'category' => ['id', 'name', 'slug'], 'images', 'primary_image_url',
                'created_at', 'updated_at',
            ]],
            'links' => ['first', 'last', 'prev', 'next'],
            'meta' => ['current_page', 'from', 'last_page', 'per_page', 'to', 'total'],
        ])
        ->assertJsonPath('meta.total', 15)
        ->assertJsonPath('meta.per_page', 12)
        ->assertJsonPath('meta.current_page', 1)
        ->assertJsonPath('meta.last_page', 2)
        ->assertJsonCount(12, 'data');
});

it('returns a product representation with computed discount, stock, and ordered images', function (): void {
    $category = Category::factory()->create(['name' => 'Lighting', 'slug' => 'lighting']);
    $product = Product::factory()->create([
        'category_id' => $category->id,
        'name' => 'Aria Desk Lamp',
        'slug' => 'aria-desk-lamp',
        'sku' => 'VEY-LGT-001',
        'price_cents' => 12900,
        'compare_at_price_cents' => 15900,
        'stock_quantity' => 3,
        'is_featured' => true,
    ]);

    ProductImage::factory()->create([
        'product_id' => $product->id,
        'path' => 'products/second.webp',
        'alt_text' => 'Side view',
        'sort_order' => 2,
    ]);
    ProductImage::factory()->create([
        'product_id' => $product->id,
        'path' => 'products/cover.webp',
        'alt_text' => 'On a walnut desk',
        'sort_order' => 0,
    ]);

    $this->getJson('/api/v1/products/aria-desk-lamp')
        ->assertOk()
        ->assertJsonPath('data.id', $product->id)
        ->assertJsonPath('data.name', 'Aria Desk Lamp')
        ->assertJsonPath('data.sku', 'VEY-LGT-001')
        ->assertJsonPath('data.price_cents', 12900)
        ->assertJsonPath('data.compare_at_price_cents', 15900)
        ->assertJsonPath('data.discount_percentage', 19)
        ->assertJsonPath('data.currency', 'USD')
        ->assertJsonPath('data.stock_quantity', 3)
        ->assertJsonPath('data.in_stock', true)
        ->assertJsonPath('data.is_active', true)
        ->assertJsonPath('data.is_featured', true)
        ->assertJsonPath('data.category.id', $category->id)
        ->assertJsonPath('data.category.name', 'Lighting')
        ->assertJsonPath('data.category.slug', 'lighting')
        ->assertJsonPath('data.primary_image_url', '/storage/products/cover.webp')
        ->assertJsonCount(2, 'data.images')
        ->assertJsonPath('data.images.0.url', '/storage/products/cover.webp')
        ->assertJsonPath('data.images.0.alt_text', 'On a walnut desk')
        ->assertJsonPath('data.images.0.sort_order', 0)
        ->assertJsonPath('data.images.1.url', '/storage/products/second.webp')
        ->assertJsonPath('data.images.1.sort_order', 2);
});

it('computes a null discount when there is no higher compare-at price', function (): void {
    $noCompare = Product::factory()->create(['price_cents' => 5000, 'compare_at_price_cents' => null]);
    $equalCompare = Product::factory()->create(['price_cents' => 5000, 'compare_at_price_cents' => 5000]);
    $lowerCompare = Product::factory()->create(['price_cents' => 5000, 'compare_at_price_cents' => 4000]);
    $outOfStock = Product::factory()->create(['stock_quantity' => 0]);

    $this->getJson("/api/v1/products/{$noCompare->slug}")
        ->assertOk()
        ->assertJsonPath('data.discount_percentage', null)
        ->assertJsonPath('data.compare_at_price_cents', null)
        ->assertJsonPath('data.primary_image_url', null)
        ->assertJsonCount(0, 'data.images');

    $this->getJson("/api/v1/products/{$equalCompare->slug}")
        ->assertOk()
        ->assertJsonPath('data.discount_percentage', null);

    $this->getJson("/api/v1/products/{$lowerCompare->slug}")
        ->assertOk()
        ->assertJsonPath('data.discount_percentage', null);

    $this->getJson("/api/v1/products/{$outOfStock->slug}")
        ->assertOk()
        ->assertJsonPath('data.stock_quantity', 0)
        ->assertJsonPath('data.in_stock', false);
});

it('hides inactive and unknown products from the public detail endpoint', function (): void {
    $inactive = Product::factory()->inactive()->create(['slug' => 'hidden-lamp']);

    $this->getJson('/api/v1/products/hidden-lamp')
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found')
        ->assertJsonPath('message', 'The requested resource was not found.')
        ->assertJsonMissingPath('data');

    $this->getJson('/api/v1/products/does-not-exist')
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');
});

it('searches products by name or sku and ignores surrounding whitespace', function (): void {
    $lamp = Product::factory()->create(['name' => 'Aria Desk Lamp', 'sku' => 'VEY-LGT-001']);
    Product::factory()->create(['name' => 'Linen Throw', 'sku' => 'VEY-HOM-004']);

    $this->getJson('/api/v1/products?search=aria')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $lamp->id);

    $this->getJson('/api/v1/products?search=VEY-HOM')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.name', 'Linen Throw');

    $this->getJson('/api/v1/products?search='.urlencode('  aria  '))
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $lamp->id);

    $this->getJson('/api/v1/products?search=nothing-matches')
        ->assertOk()
        ->assertJsonPath('meta.total', 0)
        ->assertJsonCount(0, 'data');
});

it('filters products by category, price range, and featured flag', function (): void {
    $lighting = Category::factory()->create(['name' => 'Lighting', 'slug' => 'lighting']);
    $home = Category::factory()->create(['name' => 'Home', 'slug' => 'home']);

    $cheapFeatured = Product::factory()->create([
        'category_id' => $lighting->id,
        'price_cents' => 5000,
        'is_featured' => true,
    ]);
    $expensiveFeatured = Product::factory()->create([
        'category_id' => $lighting->id,
        'price_cents' => 15000,
        'is_featured' => true,
    ]);
    $homeProduct = Product::factory()->create([
        'category_id' => $home->id,
        'price_cents' => 5000,
        'is_featured' => false,
    ]);

    $this->getJson('/api/v1/products?category=lighting')
        ->assertOk()
        ->assertJsonPath('meta.total', 2);

    $this->getJson('/api/v1/products?category=unknown-slug')
        ->assertOk()
        ->assertJsonPath('meta.total', 0)
        ->assertJsonCount(0, 'data');

    $this->getJson('/api/v1/products?min_price_cents=5000&max_price_cents=5000')
        ->assertOk()
        ->assertJsonPath('meta.total', 2)
        ->assertJsonPath('data.0.id', $homeProduct->id)
        ->assertJsonPath('data.1.id', $cheapFeatured->id);

    $this->getJson('/api/v1/products?featured=1')
        ->assertOk()
        ->assertJsonPath('meta.total', 2);

    $this->getJson('/api/v1/products?featured=true&category=lighting&min_price_cents=10000')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $expensiveFeatured->id);

    $this->getJson('/api/v1/products?featured=0')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $homeProduct->id);
});

it('supports the public sort whitelist including newest by created_at then id', function (): void {
    $alpha = Product::factory()->create(['name' => 'Alpha Lamp', 'price_cents' => 3000]);
    $zulu = Product::factory()->create(['name' => 'Zulu Lamp', 'price_cents' => 1000]);
    $mike = Product::factory()->create(['name' => 'Mike Lamp', 'price_cents' => 2000]);

    DB::table('products')->where('id', $alpha->id)->update(['created_at' => '2026-12-01 10:00:00']);
    DB::table('products')->where('id', $zulu->id)->update(['created_at' => '2026-12-03 10:00:00']);
    DB::table('products')->where('id', $mike->id)->update(['created_at' => '2026-12-02 10:00:00']);

    $this->getJson('/api/v1/products?sort=newest')
        ->assertOk()
        ->assertJsonPath('data.0.id', $zulu->id)
        ->assertJsonPath('data.1.id', $mike->id)
        ->assertJsonPath('data.2.id', $alpha->id);

    $this->getJson('/api/v1/products?sort=price_asc')
        ->assertOk()
        ->assertJsonPath('data.0.id', $zulu->id)
        ->assertJsonPath('data.1.id', $mike->id)
        ->assertJsonPath('data.2.id', $alpha->id);

    $this->getJson('/api/v1/products?sort=price_desc')
        ->assertOk()
        ->assertJsonPath('data.0.id', $alpha->id)
        ->assertJsonPath('data.2.id', $zulu->id);

    $this->getJson('/api/v1/products?sort=name_asc')
        ->assertOk()
        ->assertJsonPath('data.0.id', $alpha->id)
        ->assertJsonPath('data.1.id', $mike->id)
        ->assertJsonPath('data.2.id', $zulu->id);

    $this->getJson('/api/v1/products?sort=name_desc')
        ->assertOk()
        ->assertJsonPath('data.0.id', $zulu->id)
        ->assertJsonPath('data.2.id', $alpha->id);
});

it('paginates with per_page up to 48 and returns empty pages beyond the last page', function (): void {
    Product::factory()->count(5)->create();

    $this->getJson('/api/v1/products?per_page=2&page=2')
        ->assertOk()
        ->assertJsonPath('meta.current_page', 2)
        ->assertJsonPath('meta.per_page', 2)
        ->assertJsonPath('meta.total', 5)
        ->assertJsonPath('meta.last_page', 3)
        ->assertJsonCount(2, 'data');

    $this->getJson('/api/v1/products?per_page=2&page=9')
        ->assertOk()
        ->assertJsonPath('meta.current_page', 9)
        ->assertJsonCount(0, 'data');

    $this->getJson('/api/v1/products?per_page=48')
        ->assertOk()
        ->assertJsonPath('meta.per_page', 48);
});

it('rejects invalid public product query values with 422', function (string $query, string $field): void {
    $this->getJson('/api/v1/products?'.$query)
        ->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonPath('message', 'The given data was invalid.')
        ->assertJsonValidationErrors([$field]);
})->with([
    'unknown sort' => ['sort=popular', 'sort'],
    'per_page above max' => ['per_page=49', 'per_page'],
    'per_page below min' => ['per_page=0', 'per_page'],
    'page below min' => ['page=0', 'page'],
    'page not integer' => ['page=first', 'page'],
    'featured not boolean' => ['featured=maybe', 'featured'],
    'negative min price' => ['min_price_cents=-1', 'min_price_cents'],
    'negative max price' => ['max_price_cents=-1', 'max_price_cents'],
    'price not integer' => ['min_price_cents=12.5', 'min_price_cents'],
    'search too long' => ['search='.str_repeat('a', 101), 'search'],
    'category too long' => ['category='.str_repeat('c', 101), 'category'],
]);

it('lists all categories ordered by name with active product counts', function (): void {
    $lighting = Category::factory()->create(['name' => 'Lighting', 'slug' => 'lighting']);
    $home = Category::factory()->create(['name' => 'Home', 'slug' => 'home']);
    $empty = Category::factory()->create(['name' => 'Accessories', 'slug' => 'accessories']);

    Product::factory()->count(2)->create(['category_id' => $lighting->id]);
    Product::factory()->inactive()->create(['category_id' => $lighting->id]);
    Product::factory()->create(['category_id' => $home->id]);

    $this->getJson('/api/v1/categories')
        ->assertOk()
        ->assertJsonMissingPath('meta')
        ->assertJsonCount(3, 'data')
        ->assertJsonPath('data.0.id', $empty->id)
        ->assertJsonPath('data.0.name', 'Accessories')
        ->assertJsonPath('data.0.products_count', 0)
        ->assertJsonPath('data.1.id', $home->id)
        ->assertJsonPath('data.1.products_count', 1)
        ->assertJsonPath('data.2.id', $lighting->id)
        ->assertJsonPath('data.2.products_count', 2)
        ->assertJsonStructure([
            'data' => [['id', 'name', 'slug', 'description', 'products_count', 'created_at', 'updated_at']],
        ]);
});
