<?php

declare(strict_types=1);

namespace App\Services\Catalog;

use App\Models\Product;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

final class ProductService
{
    /**
     * @param  array<string, mixed>  $filters
     * @return LengthAwarePaginator<int, Product>
     */
    public function publicList(array $filters): LengthAwarePaginator
    {
        $search = $this->nullableString($filters['search'] ?? null);
        $category = $this->nullableString($filters['category'] ?? null);
        $sort = is_string($filters['sort'] ?? null) ? $filters['sort'] : 'newest';
        $page = (int) ($filters['page'] ?? 1);
        $perPage = (int) ($filters['per_page'] ?? 12);

        $query = Product::query()
            ->where('is_active', true)
            ->with(['category', 'images']);

        if ($search !== null) {
            $query->where(function (Builder $query) use ($search): void {
                $query->where('name', 'like', "%{$search}%")
                    ->orWhere('sku', 'like', "%{$search}%");
            });
        }

        if ($category !== null) {
            $query->whereHas('category', static fn (Builder $query): Builder => $query->where('slug', $category));
        }

        if (isset($filters['min_price_cents']) && is_numeric($filters['min_price_cents'])) {
            $query->where('price_cents', '>=', (int) $filters['min_price_cents']);
        }

        if (isset($filters['max_price_cents']) && is_numeric($filters['max_price_cents'])) {
            $query->where('price_cents', '<=', (int) $filters['max_price_cents']);
        }

        if (array_key_exists('featured', $filters)) {
            $query->where('is_featured', filter_var($filters['featured'], FILTER_VALIDATE_BOOLEAN));
        }

        $this->applySort($query, $sort);

        return $query->paginate($perPage, ['*'], 'page', $page)->withQueryString();
    }

    public function publicShow(string $slug): Product
    {
        return Product::query()
            ->where('is_active', true)
            ->where('slug', $slug)
            ->with(['category', 'images'])
            ->firstOrFail();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return LengthAwarePaginator<int, Product>
     */
    public function adminList(array $filters): LengthAwarePaginator
    {
        $search = $this->nullableString($filters['search'] ?? null);
        $status = is_string($filters['status'] ?? null) ? $filters['status'] : 'all';
        $stock = is_string($filters['stock'] ?? null) ? $filters['stock'] : null;
        $sort = is_string($filters['sort'] ?? null) ? $filters['sort'] : 'newest';
        $page = (int) ($filters['page'] ?? 1);
        $perPage = (int) ($filters['per_page'] ?? 20);

        $query = Product::query()->with(['category', 'images']);

        if ($search !== null) {
            $query->where(function (Builder $query) use ($search): void {
                $query->where('name', 'like', "%{$search}%")
                    ->orWhere('sku', 'like', "%{$search}%");
            });
        }

        if (isset($filters['category_id']) && is_numeric($filters['category_id'])) {
            $query->where('category_id', (int) $filters['category_id']);
        }

        if ($status === 'active') {
            $query->where('is_active', true);
        } elseif ($status === 'inactive') {
            $query->where('is_active', false);
        }

        if ($stock === 'low') {
            $query->where('stock_quantity', '<=', (int) config('commerce.low_stock_threshold'));
        } elseif ($stock === 'out') {
            $query->where('stock_quantity', 0);
        }

        $this->applySort($query, $sort);

        return $query->paginate($perPage, ['*'], 'page', $page)->withQueryString();
    }

    public function adminShow(Product $product): Product
    {
        return $product->load(['category', 'images']);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function create(array $data): Product
    {
        $name = trim((string) ($data['name'] ?? ''));

        $product = new Product;
        $product->category_id = (int) ($data['category_id'] ?? 0);
        $product->name = $name;
        $product->slug = $this->generateSlug($name);
        $product->sku = Str::upper(trim((string) ($data['sku'] ?? '')));
        $product->description = trim((string) ($data['description'] ?? ''));
        $product->price_cents = (int) ($data['price_cents'] ?? 0);
        $product->compare_at_price_cents = $this->nullableInt($data['compare_at_price_cents'] ?? null);
        $product->stock_quantity = (int) ($data['stock_quantity'] ?? 0);
        $product->is_active = array_key_exists('is_active', $data)
            ? filter_var($data['is_active'], FILTER_VALIDATE_BOOLEAN)
            : true;
        $product->is_featured = array_key_exists('is_featured', $data)
            ? filter_var($data['is_featured'], FILTER_VALIDATE_BOOLEAN)
            : false;
        $product->save();

        return $product->load(['category', 'images']);
    }

    /**
     * The slug is generated at creation and is never changed on update.
     *
     * @param  array<string, mixed>  $data
     */
    public function update(Product $product, array $data): Product
    {
        if (array_key_exists('category_id', $data)) {
            $product->category_id = (int) $data['category_id'];
        }

        if (array_key_exists('name', $data)) {
            $product->name = trim((string) $data['name']);
        }

        if (array_key_exists('sku', $data)) {
            $product->sku = Str::upper(trim((string) $data['sku']));
        }

        if (array_key_exists('description', $data)) {
            $product->description = trim((string) $data['description']);
        }

        if (array_key_exists('price_cents', $data)) {
            $product->price_cents = (int) $data['price_cents'];
        }

        if (array_key_exists('compare_at_price_cents', $data)) {
            $product->compare_at_price_cents = $this->nullableInt($data['compare_at_price_cents']);
        }

        if (array_key_exists('stock_quantity', $data)) {
            $product->stock_quantity = (int) $data['stock_quantity'];
        }

        if (array_key_exists('is_active', $data)) {
            $product->is_active = filter_var($data['is_active'], FILTER_VALIDATE_BOOLEAN);
        }

        if (array_key_exists('is_featured', $data)) {
            $product->is_featured = filter_var($data['is_featured'], FILTER_VALIDATE_BOOLEAN);
        }

        $product->save();

        return $product->load(['category', 'images']);
    }

    /**
     * Delete the row (cascading images/cart items and nulling order item
     * references), then remove image files after the transaction commits.
     */
    public function delete(Product $product): void
    {
        /** @var list<string> $paths */
        $paths = DB::transaction(function () use ($product): array {
            $locked = Product::query()->whereKey($product->id)->lockForUpdate()->firstOrFail();

            $paths = [];

            foreach ($locked->images()->pluck('path') as $path) {
                if (is_string($path) && $path !== '') {
                    $paths[] = $path;
                }
            }

            $locked->delete();

            return $paths;
        });

        $this->deleteImageFiles($paths);
    }

    /**
     * @param  Builder<Product>  $query
     */
    private function applySort(Builder $query, string $sort): void
    {
        match ($sort) {
            'price_asc' => $query->orderBy('price_cents')->orderBy('id'),
            'price_desc' => $query->orderByDesc('price_cents')->orderBy('id'),
            'name_asc' => $query->orderBy('name')->orderBy('id'),
            'name_desc' => $query->orderByDesc('name')->orderBy('id'),
            'stock_asc' => $query->orderBy('stock_quantity')->orderBy('id'),
            'stock_desc' => $query->orderByDesc('stock_quantity')->orderBy('id'),
            default => $query->orderByDesc('created_at')->orderByDesc('id'),
        };
    }

    private function generateSlug(string $name): string
    {
        $base = rtrim(Str::limit(Str::slug($name), 170, ''), '-');

        if ($base === '') {
            $base = 'product';
        }

        $slug = $base;
        $suffix = 2;

        while (Product::query()->where('slug', $slug)->exists()) {
            $slug = "{$base}-{$suffix}";
            $suffix++;
        }

        return $slug;
    }

    private function nullableString(mixed $value): ?string
    {
        if (! is_string($value)) {
            return null;
        }

        $value = trim($value);

        return $value === '' ? null : $value;
    }

    private function nullableInt(mixed $value): ?int
    {
        return is_numeric($value) ? (int) $value : null;
    }

    /**
     * @param  list<string>  $paths
     */
    private function deleteImageFiles(array $paths): void
    {
        if ($paths === []) {
            return;
        }

        try {
            Storage::disk('public')->delete($paths);
        } catch (Throwable $exception) {
            Log::warning('Failed to delete product image files after commit.', [
                'paths' => $paths,
                'exception' => $exception->getMessage(),
            ]);
        }
    }
}
