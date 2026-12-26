<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Catalog;

use App\Http\Controllers\Controller;
use App\Http\Requests\Catalog\ListProductsRequest;
use App\Http\Resources\ProductResource;
use App\Services\Catalog\ProductService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

final class ProductController extends Controller
{
    public function index(ListProductsRequest $request, ProductService $service): AnonymousResourceCollection
    {
        return ProductResource::collection($service->publicList($request->validated()));
    }

    public function show(string $slug, ProductService $service): JsonResponse
    {
        return (new ProductResource($service->publicShow($slug)))->response()->setStatusCode(200);
    }
}
