<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read Product $resource
 */
final class ProductResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $product = $this->resource;
        $product->loadMissing(['category', 'images']);

        $compareAtPrice = $product->compare_at_price_cents;
        $discountPercentage = $compareAtPrice !== null && $compareAtPrice > $product->price_cents
            ? (int) round((($compareAtPrice - $product->price_cents) / $compareAtPrice) * 100)
            : null;

        $cover = $product->images->first();

        return [
            'id' => $product->id,
            'name' => $product->name,
            'slug' => $product->slug,
            'sku' => $product->sku,
            'description' => $product->description,
            'price_cents' => $product->price_cents,
            'compare_at_price_cents' => $compareAtPrice,
            'discount_percentage' => $discountPercentage,
            'currency' => (string) config('commerce.currency'),
            'stock_quantity' => $product->stock_quantity,
            'in_stock' => $product->stock_quantity > 0,
            'is_active' => $product->is_active,
            'is_featured' => $product->is_featured,
            'category' => [
                'id' => $product->category->id,
                'name' => $product->category->name,
                'slug' => $product->category->slug,
            ],
            'images' => ProductImageResource::collection($product->images),
            'primary_image_url' => ProductImageResource::urlFor($cover?->path),
            'created_at' => $product->created_at?->toISOString(),
            'updated_at' => $product->updated_at?->toISOString(),
        ];
    }
}
