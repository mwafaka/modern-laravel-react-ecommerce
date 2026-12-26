<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Orders;

use App\Http\Controllers\Controller;
use App\Http\Requests\Orders\CancelOrderRequest;
use App\Http\Requests\Orders\ListOrdersRequest;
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
        $user = $this->authenticatedUser($request);

        return OrderSummaryResource::collection($service->customerList($user, $request->validated()));
    }

    public function show(Order $order, OrderService $service): JsonResponse
    {
        $this->authorize('view', $order);

        return (new OrderDetailResource($service->detail($order)))->response()->setStatusCode(200);
    }

    public function cancel(CancelOrderRequest $request, Order $order, OrderService $service): JsonResponse
    {
        $user = $this->authenticatedUser($request);
        $this->authorize('cancel', $order);

        $note = $request->validated('note');
        $order = $service->cancelByCustomer($order, $user, is_string($note) ? $note : null);

        return (new OrderDetailResource($order))->response()->setStatusCode(200);
    }
}
