<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Cart;
use App\Services\Pricing\ShippingCalculator;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read Cart $resource
 */
final class CartResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $cart = $this->resource;
        $cart->loadMissing(['items.product.images']);

        $items = [];
        $lineCount = 0;
        $totalQuantity = 0;
        $availableSubtotal = 0;
        $hasUnavailableItems = false;

        foreach ($cart->items as $item) {
            $product = $item->product;
            $lineTotal = $product->price_cents * $item->quantity;
            $available = $product->is_active && $product->stock_quantity >= $item->quantity;
            $issue = null;

            if (! $available) {
                $hasUnavailableItems = true;

                if (! $product->is_active) {
                    $issue = "\"{$product->name}\" is no longer available.";
                } elseif ($product->stock_quantity <= 0) {
                    $issue = "\"{$product->name}\" is out of stock.";
                } else {
                    $issue = "Only {$product->stock_quantity} units of \"{$product->name}\" are available.";
                }
            } else {
                $availableSubtotal += $lineTotal;
            }

            $lineCount++;
            $totalQuantity += $item->quantity;

            $items[] = [
                'id' => $item->id,
                'quantity' => $item->quantity,
                'unit_price_cents' => $product->price_cents,
                'line_total_cents' => $lineTotal,
                'available' => $available,
                'issue' => $issue,
                'product' => [
                    'id' => $product->id,
                    'name' => $product->name,
                    'slug' => $product->slug,
                    'price_cents' => $product->price_cents,
                    'compare_at_price_cents' => $product->compare_at_price_cents,
                    'stock_quantity' => $product->stock_quantity,
                    'is_active' => $product->is_active,
                    'primary_image_url' => ProductImageResource::urlFor($product->images->first()?->path),
                ],
            ];
        }

        $shippingTotal = app(ShippingCalculator::class)->shippingCents($availableSubtotal);

        return [
            'id' => $cart->id,
            'items' => $items,
            'line_count' => $lineCount,
            'total_quantity' => $totalQuantity,
            'has_unavailable_items' => $hasUnavailableItems,
            'subtotal_cents' => $availableSubtotal,
            'shipping_total_cents' => $shippingTotal,
            'total_cents' => $availableSubtotal + $shippingTotal,
            'free_shipping_threshold_cents' => (int) config('commerce.free_shipping_threshold_cents'),
            'currency' => (string) config('commerce.currency'),
        ];
    }
}
