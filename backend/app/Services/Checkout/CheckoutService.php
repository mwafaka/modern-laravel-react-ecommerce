<?php

declare(strict_types=1);

namespace App\Services\Checkout;

use App\Enums\OrderStatus;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Exceptions\CartEmptyException;
use App\Exceptions\InsufficientStockException;
use App\Models\Cart;
use App\Models\CartItem;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Services\Pricing\ShippingCalculator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Places an order from the caller's cart atomically.
 *
 * Lock order: cart row -> product rows ascending by id. Prices, totals, and
 * shipping are always recomputed from the locked product rows; the request
 * never supplies money values.
 */
final class CheckoutService
{
    public function __construct(private readonly ShippingCalculator $shipping) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function placeOrder(User $user, array $data): Order
    {
        $orderId = DB::transaction(function () use ($user, $data): int {
            $cart = Cart::query()->where('user_id', $user->id)->lockForUpdate()->first();

            if (! $cart instanceof Cart) {
                throw new CartEmptyException;
            }

            /** @var Collection<int, CartItem> $items */
            $items = $cart->items()->orderBy('id')->get();

            if ($items->isEmpty()) {
                throw new CartEmptyException;
            }

            $productIds = [];

            foreach ($items as $item) {
                $productIds[] = $item->product_id;
            }

            sort($productIds);
            $productIds = array_values(array_unique($productIds));

            /** @var Collection<int, Product> $products */
            $products = Product::query()
                ->with('images')
                ->whereIn('id', $productIds)
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy(static fn (Product $product): int => $product->id);

            $failures = [];

            foreach ($items as $item) {
                $product = $products->get($item->product_id);

                if (! $product instanceof Product) {
                    $failures[] = 'A product in your cart is no longer available.';

                    continue;
                }

                if (! $product->is_active || $product->stock_quantity === 0) {
                    $failures[] = "\"{$product->name}\" is no longer available.";

                    continue;
                }

                if ($product->stock_quantity < $item->quantity) {
                    $failures[] = "Only {$product->stock_quantity} units of \"{$product->name}\" are available.";
                }
            }

            if ($failures !== []) {
                throw InsufficientStockException::forCartItems($failures);
            }

            /** @var list<array{product: Product, quantity: int, unit_price_cents: int, line_total_cents: int}> $lines */
            $lines = [];
            $subtotal = 0;

            foreach ($items as $item) {
                $product = $products->get($item->product_id);

                if (! $product instanceof Product) {
                    continue;
                }

                $lineTotal = $product->price_cents * $item->quantity;
                $subtotal += $lineTotal;

                $lines[] = [
                    'product' => $product,
                    'quantity' => $item->quantity,
                    'unit_price_cents' => $product->price_cents,
                    'line_total_cents' => $lineTotal,
                ];
            }

            $shippingTotal = $this->shipping->shippingCents($subtotal);

            $order = Order::query()->create([
                'order_number' => 'VY-'.Str::upper((string) Str::ulid()),
                'user_id' => $user->id,
                'status' => OrderStatus::Pending,
                'payment_status' => PaymentStatus::Pending,
                'payment_method' => PaymentMethod::from((string) ($data['payment_method'] ?? PaymentMethod::Cod->value)),
                'shipping_name' => trim((string) ($data['shipping_name'] ?? '')),
                'shipping_phone' => trim((string) ($data['shipping_phone'] ?? '')),
                'shipping_address_line1' => trim((string) ($data['shipping_address_line1'] ?? '')),
                'shipping_address_line2' => $this->nullableString($data['shipping_address_line2'] ?? null),
                'shipping_city' => trim((string) ($data['shipping_city'] ?? '')),
                'shipping_state' => trim((string) ($data['shipping_state'] ?? '')),
                'shipping_postal_code' => trim((string) ($data['shipping_postal_code'] ?? '')),
                'shipping_country' => trim((string) ($data['shipping_country'] ?? '')),
                'customer_note' => $this->nullableString($data['customer_note'] ?? null),
                'subtotal_cents' => $subtotal,
                'shipping_total_cents' => $shippingTotal,
                'total_cents' => $subtotal + $shippingTotal,
                'placed_at' => now(),
            ]);

            foreach ($lines as $line) {
                $product = $line['product'];
                $cover = $product->images->first();

                $order->items()->create([
                    'product_id' => $product->id,
                    'product_name' => $product->name,
                    'product_sku' => $product->sku,
                    'product_image' => $cover?->path,
                    'unit_price_cents' => $line['unit_price_cents'],
                    'quantity' => $line['quantity'],
                    'line_total_cents' => $line['line_total_cents'],
                ]);

                $product->stock_quantity -= $line['quantity'];
                $product->save();
            }

            $order->statusHistory()->create([
                'changed_by_id' => $user->id,
                'from_status' => null,
                'to_status' => OrderStatus::Pending,
                'note' => 'Order placed',
            ]);

            $cart->items()->delete();

            return $order->id;
        });

        /** @var Order $order */
        $order = Order::query()
            ->with(['user', 'items', 'statusHistory.changedBy'])
            ->findOrFail($orderId);

        return $order;
    }

    private function nullableString(mixed $value): ?string
    {
        if (! is_string($value)) {
            return null;
        }

        $value = trim($value);

        return $value === '' ? null : $value;
    }
}
