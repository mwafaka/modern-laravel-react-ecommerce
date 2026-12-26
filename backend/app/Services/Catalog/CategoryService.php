<?php

declare(strict_types=1);

namespace App\Services\Catalog;

use App\Exceptions\CategoryInUseException;
use App\Models\Category;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class CategoryService
{
    /**
     * Public categories ordered by name with active product counts.
     *
     * @return Collection<int, Category>
     */
    public function publicList(): Collection
    {
        return Category::query()
            ->withCount([
                'products' => static fn (Builder $query): Builder => $query->where('is_active', true),
            ])
            ->orderBy('name')
            ->orderBy('id')
            ->get();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return LengthAwarePaginator<int, Category>
     */
    public function adminList(array $filters): LengthAwarePaginator
    {
        $search = $this->nullableString($filters['search'] ?? null);
        $sort = is_string($filters['sort'] ?? null) ? $filters['sort'] : 'name_asc';
        $page = (int) ($filters['page'] ?? 1);
        $perPage = (int) ($filters['per_page'] ?? 20);

        $query = Category::query()->withCount('products');

        if ($search !== null) {
            $query->where('name', 'like', "%{$search}%");
        }

        match ($sort) {
            'name_desc' => $query->orderByDesc('name')->orderByDesc('id'),
            'newest' => $query->orderByDesc('created_at')->orderByDesc('id'),
            default => $query->orderBy('name')->orderBy('id'),
        };

        return $query->paginate($perPage, ['*'], 'page', $page)->withQueryString();
    }

    /**
     * Load the product count needed by the admin resource.
     */
    public function adminShow(Category $category): Category
    {
        return $category->loadCount('products');
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function create(array $data): Category
    {
        $name = trim((string) ($data['name'] ?? ''));

        $category = new Category;
        $category->name = $name;
        $category->slug = $this->generateSlug($name);
        $category->description = $this->nullableString($data['description'] ?? null);
        $category->save();

        return $category->loadCount('products');
    }

    /**
     * The slug is generated at creation and is never changed on update.
     *
     * @param  array<string, mixed>  $data
     */
    public function update(Category $category, array $data): Category
    {
        if (array_key_exists('name', $data)) {
            $category->name = trim((string) $data['name']);
        }

        if (array_key_exists('description', $data)) {
            $category->description = $this->nullableString($data['description']);
        }

        $category->save();

        return $category->loadCount('products');
    }

    public function delete(Category $category): void
    {
        DB::transaction(function () use ($category): void {
            $locked = Category::query()->whereKey($category->id)->lockForUpdate()->firstOrFail();

            if ($locked->products()->exists()) {
                throw new CategoryInUseException;
            }

            $locked->delete();
        });
    }

    private function generateSlug(string $name): string
    {
        $base = rtrim(Str::limit(Str::slug($name), 110, ''), '-');

        if ($base === '') {
            $base = 'category';
        }

        $slug = $base;
        $suffix = 2;

        while (Category::query()->where('slug', $slug)->exists()) {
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
}
