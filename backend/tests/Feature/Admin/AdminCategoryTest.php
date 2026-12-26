<?php

declare(strict_types=1);

use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

it('lists categories with all-product counts, search, sort, and pagination', function (): void {
    $admin = User::factory()->admin()->create();
    $lighting = Category::factory()->create(['name' => 'Lighting', 'slug' => 'lighting']);
    $home = Category::factory()->create(['name' => 'Home', 'slug' => 'home']);
    $accessories = Category::factory()->create(['name' => 'Accessories', 'slug' => 'accessories']);

    Product::factory()->count(2)->create(['category_id' => $lighting->id]);
    Product::factory()->inactive()->create(['category_id' => $lighting->id]);
    Product::factory()->create(['category_id' => $home->id]);

    DB::table('categories')->where('id', $accessories->id)->update(['created_at' => '2026-12-20 10:00:00']);
    DB::table('categories')->where('id', $lighting->id)->update(['created_at' => '2026-12-21 10:00:00']);
    DB::table('categories')->where('id', $home->id)->update(['created_at' => '2026-12-22 10:00:00']);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/categories')
        ->assertOk()
        ->assertJsonPath('meta.total', 3)
        ->assertJsonPath('meta.per_page', 20)
        ->assertJsonPath('data.0.id', $accessories->id)
        ->assertJsonPath('data.1.id', $home->id)
        ->assertJsonPath('data.1.products_count', 1)
        ->assertJsonPath('data.2.id', $lighting->id)
        ->assertJsonPath('data.2.products_count', 3);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/categories?search=light')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $lighting->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/categories?sort=name_desc')
        ->assertOk()
        ->assertJsonPath('data.0.id', $lighting->id)
        ->assertJsonPath('data.2.id', $accessories->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/categories?sort=newest')
        ->assertOk()
        ->assertJsonPath('data.0.id', $home->id)
        ->assertJsonPath('data.1.id', $lighting->id)
        ->assertJsonPath('data.2.id', $accessories->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/categories?per_page=2&page=2')
        ->assertOk()
        ->assertJsonPath('meta.per_page', 2)
        ->assertJsonPath('meta.current_page', 2)
        ->assertJsonCount(1, 'data');
});

it('validates admin category list query parameters', function (string $query, string $field): void {
    $admin = User::factory()->admin()->create();

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/categories?'.$query)
        ->assertUnprocessable()
        ->assertJsonValidationErrors([$field]);
})->with([
    'invalid sort' => ['sort=popular', 'sort'],
    'per_page above max' => ['per_page=101', 'per_page'],
    'per_page below min' => ['per_page=0', 'per_page'],
    'page below min' => ['page=0', 'page'],
    'search too long' => ['search='.str_repeat('a', 101), 'search'],
]);

it('creates a category with a generated slug and unique name', function (): void {
    $admin = User::factory()->admin()->create();

    $this->loginAs($admin)->fromSpa()->postJson('/api/v1/admin/categories', [
        'name' => '  Home & Living  ',
        'description' => '  Warm textiles and small comforts.  ',
        // Client-supplied slugs are ignored.
        'slug' => 'client-supplied-slug',
    ])
        ->assertCreated()
        ->assertJsonPath('data.name', 'Home & Living')
        ->assertJsonPath('data.slug', 'home-living')
        ->assertJsonPath('data.description', 'Warm textiles and small comforts.')
        ->assertJsonPath('data.products_count', 0)
        ->assertJsonStructure([
            'data' => ['id', 'name', 'slug', 'description', 'products_count', 'created_at', 'updated_at'],
        ]);

    expect(Category::query()->sole()->slug)->toBe('home-living');
});

it('appends a numeric suffix when generated category slugs collide', function (): void {
    $admin = User::factory()->admin()->create();
    $first = Category::factory()->create(['name' => 'Home Living', 'slug' => 'home-living']);

    $this->loginAs($admin)->fromSpa()->postJson('/api/v1/admin/categories', [
        'name' => 'Home & Living',
    ])
        ->assertCreated()
        ->assertJsonPath('data.slug', 'home-living-2');

    $this->loginAs($admin)->fromSpa()->postJson('/api/v1/admin/categories', [
        'name' => 'Home-Living!',
    ])
        ->assertCreated()
        ->assertJsonPath('data.slug', 'home-living-3');

    expect($first->fresh()?->slug)->toBe('home-living');
});

it('validates category create and update payloads', function (): void {
    $admin = User::factory()->admin()->create();
    $existing = Category::factory()->create(['name' => 'Lighting']);
    $other = Category::factory()->create(['name' => 'Home']);

    $this->loginAs($admin)->fromSpa()->postJson('/api/v1/admin/categories', [
        'name' => 'Lighting',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['name']);

    $this->loginAs($admin)->fromSpa()->postJson('/api/v1/admin/categories', [
        'name' => '',
        'description' => str_repeat('d', 2001),
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['name', 'description']);

    $this->loginAs($admin)->fromSpa()->postJson('/api/v1/admin/categories', [
        'name' => str_repeat('n', 101),
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['name']);

    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/categories/{$existing->id}", [
        'name' => $other->name,
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['name']);

    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/categories/{$existing->id}", [
        'name' => '',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['name']);
});

it('shows and updates a category while keeping its slug immutable', function (): void {
    $admin = User::factory()->admin()->create();
    $category = Category::factory()->create([
        'name' => 'Lighting',
        'slug' => 'lighting',
        'description' => 'Original description',
    ]);
    Product::factory()->create(['category_id' => $category->id]);

    $this->loginAs($admin)->fromSpa()->getJson("/api/v1/admin/categories/{$category->id}")
        ->assertOk()
        ->assertJsonPath('data.id', $category->id)
        ->assertJsonPath('data.products_count', 1);

    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/categories/{$category->id}", [
        'name' => '  Soft Lighting  ',
        'description' => 'Updated description',
        'slug' => 'hijacked-slug',
    ])
        ->assertOk()
        ->assertJsonPath('data.name', 'Soft Lighting')
        ->assertJsonPath('data.slug', 'lighting')
        ->assertJsonPath('data.description', 'Updated description')
        ->assertJsonPath('data.products_count', 1);

    // Updating with the same name is allowed (unique ignores the current row).
    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/categories/{$category->id}", [
        'name' => 'Soft Lighting',
    ])->assertOk();

    // Description is nullable.
    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/categories/{$category->id}", [
        'description' => null,
    ])
        ->assertOk()
        ->assertJsonPath('data.description', null)
        ->assertJsonPath('data.name', 'Soft Lighting');

    expect($category->fresh()?->slug)->toBe('lighting');

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/categories/999999')
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');
});

it('deletes an unused category with 204 but rejects deleting a category with products', function (): void {
    $admin = User::factory()->admin()->create();
    $unused = Category::factory()->create();
    $inUse = Category::factory()->create();

    Product::factory()->inactive()->create(['category_id' => $inUse->id]);

    $this->loginAs($admin)->fromSpa()->deleteJson("/api/v1/admin/categories/{$inUse->id}")
        ->assertStatus(409)
        ->assertJsonPath('code', 'category_in_use')
        ->assertJsonMissingPath('data');

    expect(Category::query()->find($inUse->id))->not->toBeNull();

    $this->loginAs($admin)->fromSpa()->deleteJson("/api/v1/admin/categories/{$unused->id}")
        ->assertNoContent();

    expect(Category::query()->find($unused->id))->toBeNull();

    $this->loginAs($admin)->fromSpa()->deleteJson("/api/v1/admin/categories/{$unused->id}")
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');
});
