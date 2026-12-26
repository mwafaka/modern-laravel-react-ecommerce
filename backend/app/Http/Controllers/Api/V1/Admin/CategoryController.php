<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ListCategoriesRequest;
use App\Http\Requests\Admin\StoreCategoryRequest;
use App\Http\Requests\Admin\UpdateCategoryRequest;
use App\Http\Resources\CategoryResource;
use App\Models\Category;
use App\Services\Catalog\CategoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

final class CategoryController extends Controller
{
    public function index(ListCategoriesRequest $request, CategoryService $service): AnonymousResourceCollection
    {
        return CategoryResource::collection($service->adminList($request->validated()));
    }

    public function store(StoreCategoryRequest $request, CategoryService $service): JsonResponse
    {
        return (new CategoryResource($service->create($request->validated())))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Category $category, CategoryService $service): JsonResponse
    {
        return (new CategoryResource($service->adminShow($category)))->response()->setStatusCode(200);
    }

    public function update(UpdateCategoryRequest $request, Category $category, CategoryService $service): JsonResponse
    {
        return (new CategoryResource($service->update($category, $request->validated())))
            ->response()
            ->setStatusCode(200);
    }

    public function destroy(Category $category, CategoryService $service): Response
    {
        $service->delete($category);

        return response()->noContent();
    }
}
