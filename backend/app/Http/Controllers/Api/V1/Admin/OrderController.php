<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\OrderStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ListOrdersRequest;
use App\Http\Requests\Admin\UpdateOrderStatusRequest;
use App\Http\Resources\OrderDetailResource;
use App\Http\Resources\OrderSummaryResource;
use App\Models\Order;
use App\Services\Orders\OrderService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

final class OrderController extends Controller
{
    public function index(ListOrdersRequest $request, OrderService $service): AnonymousResourceCollection
    {
        return OrderSummaryResource::collection($service->adminList($request->validated()));
    }

    public function show(Order $order, OrderService $service): JsonResponse
    {
        $this->authorize('view', $order);

        return (new OrderDetailResource($service->detail($order)))->response()->setStatusCode(200);
    }

    public function updateStatus(UpdateOrderStatusRequest $request, Order $order, OrderService $service): JsonResponse
    {
        $this->authorize('updateStatus', $order);

        $admin = $this->authenticatedUser($request);
        $status = $request->validated('status');
        $note = $request->validated('note');

        $order = $service->updateStatusByAdmin(
            order: $order,
            admin: $admin,
            target: OrderStatus::from(is_string($status) ? $status : ''),
            note: is_string($note) ? $note : null,
        );

        return (new OrderDetailResource($order))->response()->setStatusCode(200);
    }
}
