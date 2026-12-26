<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ListProductsRequest;
use App\Http\Requests\Admin\StoreProductRequest;
use App\Http\Requests\Admin\UpdateProductRequest;
use App\Http\Resources\ProductResource;
use App\Models\Product;
use App\Services\Catalog\ProductService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

final class ProductController extends Controller
{
    public function index(ListProductsRequest $request, ProductService $service): AnonymousResourceCollection
    {
        return ProductResource::collection($service->adminList($request->validated()));
    }

    public function store(StoreProductRequest $request, ProductService $service): JsonResponse
    {
        return (new ProductResource($service->create($request->validated())))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Product $product, ProductService $service): JsonResponse
    {
        return (new ProductResource($service->adminShow($product)))->response()->setStatusCode(200);
    }

    public function update(UpdateProductRequest $request, Product $product, ProductService $service): JsonResponse
    {
        return (new ProductResource($service->update($product, $request->validated())))
            ->response()
            ->setStatusCode(200);
    }

    public function destroy(Product $product, ProductService $service): Response
    {
        $service->delete($product);

        return response()->noContent();
    }
}
