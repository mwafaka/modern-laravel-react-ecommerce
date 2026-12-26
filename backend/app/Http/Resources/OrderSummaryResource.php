<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Order;
use App\Models\OrderItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read Order $resource
 */
class OrderSummaryResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $order = $this->resource;
        $order->loadMissing(['user', 'items']);

        $totalQuantity = 0;

        foreach ($order->items as $item) {
            /** @var OrderItem $item */
            $totalQuantity += $item->quantity;
        }

        return [
            'id' => $order->id,
            'order_number' => $order->order_number,
            'status' => $order->status->value,
            'payment_status' => $order->payment_status->value,
            'payment_method' => $order->payment_method->value,
            'customer' => [
                'id' => $order->user->id,
                'name' => $order->user->name,
                'email' => $order->user->email,
            ],
            'subtotal_cents' => $order->subtotal_cents,
            'shipping_total_cents' => $order->shipping_total_cents,
            'total_cents' => $order->total_cents,
            'currency' => (string) config('commerce.currency'),
            'total_quantity' => $totalQuantity,
            'placed_at' => $order->placed_at->toISOString(),
        ];
    }
}
