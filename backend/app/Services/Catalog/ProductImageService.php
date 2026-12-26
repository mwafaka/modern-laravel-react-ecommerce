<?php

declare(strict_types=1);

namespace App\Services\Catalog;

use App\Exceptions\ImageLimitExceededException;
use App\Models\Product;
use App\Models\ProductImage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

final class ProductImageService
{
    public function upload(Product $product, UploadedFile $file, ?string $altText = null): ProductImage
    {
        $maximum = (int) config('commerce.max_product_images');
        $altText = $this->nullableString($altText);
        $extension = $this->extensionFor($file);

        return DB::transaction(function () use ($product, $file, $altText, $extension, $maximum): ProductImage {
            $locked = Product::query()->whereKey($product->id)->lockForUpdate()->firstOrFail();

            $existing = $locked->images()->count();

            if ($existing >= $maximum) {
                throw new ImageLimitExceededException($maximum);
            }

            $sortOrder = $existing === 0 ? 0 : ((int) $locked->images()->max('sort_order')) + 1;
            $filename = Str::lower((string) Str::ulid()).'.'.$extension;
            $path = $file->storeAs('products', $filename, 'public');

            if (! is_string($path) || $path === '') {
                throw new RuntimeException('The product image could not be stored.');
            }

            try {
                return $locked->images()->create([
                    'path' => $path,
                    'alt_text' => $altText,
                    'sort_order' => $sortOrder,
                ]);
            } catch (Throwable $exception) {
                Storage::disk('public')->delete($path);

                throw $exception;
            }
        });
    }

    /**
     * Delete one image belonging to the product and remove its file after the
     * database transaction commits. The cover (lowest sort_order, then id) is
     * derived at read time, so deleting it promotes the next image.
     */
    public function delete(Product $product, ProductImage $image): void
    {
        $path = DB::transaction(function () use ($product, $image): string {
            $lockedProduct = Product::query()->whereKey($product->id)->lockForUpdate()->firstOrFail();

            // Re-resolve through the product's images so an image id belonging
            // to another product is treated as not found.
            $lockedImage = $lockedProduct->images()->whereKey($image->id)->firstOrFail();
            $path = $lockedImage->path;
            $lockedImage->delete();

            return $path;
        });

        try {
            Storage::disk('public')->delete($path);
        } catch (Throwable $exception) {
            Log::warning('Failed to delete product image file after commit.', [
                'path' => $path,
                'exception' => $exception->getMessage(),
            ]);
        }
    }

    private function extensionFor(UploadedFile $file): string
    {
        return match ($file->getMimeType()) {
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            default => throw new RuntimeException('Unsupported image type.'),
        };
    }

    private function nullableString(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $value = trim($value);

        return $value === '' ? null : $value;
    }
}
