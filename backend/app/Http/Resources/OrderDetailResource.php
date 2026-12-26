<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderStatusHistory;
use App\Models\User;
use Illuminate\Http\Request;

/**
 * @property-read Order $resource
 */
final class OrderDetailResource extends OrderSummaryResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $order = $this->resource;
        $order->loadMissing(['items', 'statusHistory.changedBy']);

        $items = [];

        foreach ($order->items as $item) {
            /** @var OrderItem $item */
            $items[] = [
                'id' => $item->id,
                'product_id' => $item->product_id,
                'name' => $item->product_name,
                'sku' => $item->product_sku,
                'image_url' => ProductImageResource::urlFor($item->product_image),
                'unit_price_cents' => $item->unit_price_cents,
                'quantity' => $item->quantity,
                'line_total_cents' => $item->line_total_cents,
            ];
        }

        $statusHistory = [];

        foreach ($order->statusHistory as $entry) {
            /** @var OrderStatusHistory $entry */
            $changedBy = $entry->changedBy;

            $statusHistory[] = [
                'id' => $entry->id,
                'from_status' => $entry->from_status?->value,
                'to_status' => $entry->to_status->value,
                'note' => $entry->note,
                'changed_by' => $changedBy instanceof User ? [
                    'id' => $changedBy->id,
                    'name' => $changedBy->name,
                ] : null,
                'created_at' => $entry->created_at?->toISOString(),
            ];
        }

        return [
            ...parent::toArray($request),
            'shipping' => [
                'name' => $order->shipping_name,
                'phone' => $order->shipping_phone,
                'address_line1' => $order->shipping_address_line1,
                'address_line2' => $order->shipping_address_line2,
                'city' => $order->shipping_city,
                'state' => $order->shipping_state,
                'postal_code' => $order->shipping_postal_code,
                'country' => $order->shipping_country,
            ],
            'customer_note' => $order->customer_note,
            'items' => $items,
            'total_quantity' => array_sum(array_column($items, 'quantity')),
            'created_at' => $order->created_at?->toISOString(),
            'updated_at' => $order->updated_at?->toISOString(),
            'status_history' => $statusHistory,
        ];
    }
}
