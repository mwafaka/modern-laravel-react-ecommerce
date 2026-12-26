<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ListCustomersRequest;
use App\Http\Requests\Admin\UpdateCustomerRequest;
use App\Http\Resources\CustomerDetailResource;
use App\Http\Resources\CustomerResource;
use App\Models\User;
use App\Services\Customers\CustomerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

final class CustomerController extends Controller
{
    public function index(ListCustomersRequest $request, CustomerService $service): AnonymousResourceCollection
    {
        return CustomerResource::collection($service->adminList($request->validated()));
    }

    public function show(User $user, CustomerService $service): JsonResponse
    {
        return (new CustomerDetailResource($service->adminDetail($user)))->response()->setStatusCode(200);
    }

    public function update(UpdateCustomerRequest $request, User $user, CustomerService $service): JsonResponse
    {
        $customer = $service->setActive($user, $request->boolean('is_active'));

        return (new CustomerDetailResource($customer))->response()->setStatusCode(200);
    }
}
