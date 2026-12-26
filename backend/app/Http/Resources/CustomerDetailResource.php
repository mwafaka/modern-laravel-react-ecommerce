<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Order;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;

/**
 * @property-read User $resource
 */
final class CustomerDetailResource extends CustomerResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $recentOrders = $this->resource->relationLoaded('recentOrders')
            ? $this->resource->getRelation('recentOrders')
            : null;

        /** @var Collection<int, Order> $orders */
        $orders = $recentOrders instanceof Collection ? $recentOrders : new Collection;

        return [
            ...parent::toArray($request),
            'recent_orders' => OrderSummaryResource::collection($orders),
        ];
    }
}
