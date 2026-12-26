<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UploadProductImageRequest;
use App\Http\Resources\ProductImageResource;
use App\Models\Product;
use App\Models\ProductImage;
use App\Services\Catalog\ProductImageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;

final class ProductImageController extends Controller
{
    public function store(UploadProductImageRequest $request, Product $product, ProductImageService $service): JsonResponse
    {
        $file = $request->file('image');

        if (! $file instanceof UploadedFile) {
            throw ValidationException::withMessages([
                'image' => ['The image field is required.'],
            ]);
        }

        $altText = $request->validated('alt_text');
        $image = $service->upload($product, $file, is_string($altText) ? $altText : null);

        return (new ProductImageResource($image))->response()->setStatusCode(201);
    }

    public function destroy(Product $product, ProductImage $productImage, ProductImageService $service): Response
    {
        $service->delete($product, $productImage);

        return response()->noContent();
    }
}
