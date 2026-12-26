<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\ProductImage;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read ProductImage $resource
 */
final class ProductImageResource extends JsonResource
{
    /**
     * Public URL for a stored image path, or null when there is no image.
     */
    public static function urlFor(?string $path): ?string
    {
        if ($path === null) {
            return null;
        }

        $path = ltrim($path, '/');

        return $path === '' ? null : '/storage/'.$path;
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->resource->id,
            'url' => self::urlFor($this->resource->path),
            'alt_text' => $this->resource->alt_text,
            'sort_order' => $this->resource->sort_order,
        ];
    }
}
