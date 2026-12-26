<?php

declare(strict_types=1);

namespace App\Services\Orders;

use App\Enums\OrderStatus;
use App\Enums\PaymentStatus;
use App\Exceptions\InvalidOrderTransitionException;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;

final class OrderService
{
    /**
     * @param  array<string, mixed>  $filters
     * @return LengthAwarePaginator<int, Order>
     */
    public function customerList(User $user, array $filters): LengthAwarePaginator
    {
        $page = (int) ($filters['page'] ?? 1);
        $perPage = (int) ($filters['per_page'] ?? 10);

        return Order::query()
            ->where('user_id', $user->id)
            ->with(['user', 'items'])
            ->orderByDesc('placed_at')
            ->orderByDesc('id')
            ->paginate($perPage, ['*'], 'page', $page)
            ->withQueryString();
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return LengthAwarePaginator<int, Order>
     */
    public function adminList(array $filters): LengthAwarePaginator
    {
        $search = $this->nullableString($filters['search'] ?? null);
        $status = $this->nullableString($filters['status'] ?? null);
        $paymentStatus = $this->nullableString($filters['payment_status'] ?? null);
        $from = $this->nullableString($filters['from'] ?? null);
        $to = $this->nullableString($filters['to'] ?? null);
        $sort = is_string($filters['sort'] ?? null) ? $filters['sort'] : 'newest';
        $page = (int) ($filters['page'] ?? 1);
        $perPage = (int) ($filters['per_page'] ?? 20);

        $query = Order::query()->with(['user', 'items']);

        if ($search !== null) {
            $query->where(function (Builder $query) use ($search): void {
                $query->where('order_number', 'like', "%{$search}%")
                    ->orWhereHas('user', function (Builder $query) use ($search): void {
                        $query->where('name', 'like', "%{$search}%")
                            ->orWhere('email', 'like', "%{$search}%");
                    });
            });
        }

        if ($status !== null) {
            $query->where('status', $status);
        }

        if ($paymentStatus !== null) {
            $query->where('payment_status', $paymentStatus);
        }

        if ($from !== null) {
            $query->whereDate('placed_at', '>=', $from);
        }

        if ($to !== null) {
            $query->whereDate('placed_at', '<=', $to);
        }

        match ($sort) {
            'oldest' => $query->orderBy('placed_at')->orderBy('id'),
            'total_desc' => $query->orderByDesc('total_cents')->orderByDesc('id'),
            'total_asc' => $query->orderBy('total_cents')->orderBy('id'),
            default => $query->orderByDesc('placed_at')->orderByDesc('id'),
        };

        return $query->paginate($perPage, ['*'], 'page', $page)->withQueryString();
    }

    public function detail(Order $order): Order
    {
        return $order->load(['user', 'items', 'statusHistory.changedBy']);
    }

    /**
     * Customers may cancel only their own pending orders. Restocks every item
     * whose product still exists and keeps payment_status pending because no
     * money was collected.
     */
    public function cancelByCustomer(Order $order, User $customer, ?string $note = null): Order
    {
        $orderId = DB::transaction(function () use ($order, $customer, $note): int {
            $locked = Order::query()->whereKey($order->id)->lockForUpdate()->firstOrFail();
            $from = $locked->status;

            if ($from !== OrderStatus::Pending || ! $from->canTransitionTo(OrderStatus::Cancelled)) {
                throw new InvalidOrderTransitionException($from, OrderStatus::Cancelled);
            }

            $this->restock($locked);

            $locked->status = OrderStatus::Cancelled;
            $locked->save();

            $locked->statusHistory()->create([
                'changed_by_id' => $customer->id,
                'from_status' => $from,
                'to_status' => OrderStatus::Cancelled,
                'note' => $this->resolveNote($note, 'Cancelled by customer'),
            ]);

            return $locked->id;
        });

        /** @var Order $fresh */
        $fresh = Order::query()->findOrFail($orderId);

        return $this->detail($fresh);
    }

    /**
     * Admin status transitions: lock order -> validate transition -> restock
     * (when cancelling) -> update status/payment -> append history.
     */
    public function updateStatusByAdmin(Order $order, User $admin, OrderStatus $target, ?string $note = null): Order
    {
        $orderId = DB::transaction(function () use ($order, $admin, $target, $note): int {
            $locked = Order::query()->whereKey($order->id)->lockForUpdate()->firstOrFail();
            $from = $locked->status;

            if (! $from->canTransitionTo($target)) {
                throw new InvalidOrderTransitionException($from, $target);
            }

            if ($target === OrderStatus::Cancelled) {
                $this->restock($locked);
            }

            $locked->status = $target;

            if ($target === OrderStatus::Delivered) {
                $locked->payment_status = PaymentStatus::Paid;
            }

            $locked->save();

            $locked->statusHistory()->create([
                'changed_by_id' => $admin->id,
                'from_status' => $from,
                'to_status' => $target,
                'note' => $this->resolveNote($note, $this->defaultNote($from, $target)),
            ]);

            return $locked->id;
        });

        /** @var Order $fresh */
        $fresh = Order::query()->findOrFail($orderId);

        return $this->detail($fresh);
    }

    /**
     * Restock every still-existing product referenced by the order. Product
     * locks are taken in ascending id order, matching checkout.
     */
    private function restock(Order $order): void
    {
        $items = $order->items()
            ->whereNotNull('product_id')
            ->orderBy('product_id')
            ->get();

        if ($items->isEmpty()) {
            return;
        }

        $productIds = [];

        foreach ($items as $item) {
            if ($item->product_id !== null) {
                $productIds[] = $item->product_id;
            }
        }

        sort($productIds);
        $productIds = array_values(array_unique($productIds));

        /** @var Collection<int, Product> $products */
        $products = Product::query()
            ->whereIn('id', $productIds)
            ->orderBy('id')
            ->lockForUpdate()
            ->get()
            ->keyBy(static fn (Product $product): int => $product->id);

        foreach ($items as $item) {
            if ($item->product_id === null) {
                continue;
            }

            $product = $products->get($item->product_id);

            if (! $product instanceof Product) {
                continue;
            }

            $product->stock_quantity += $item->quantity;
            $product->save();
        }
    }

    private function defaultNote(OrderStatus $from, OrderStatus $to): string
    {
        return match (true) {
            $from === OrderStatus::Pending && $to === OrderStatus::Processing => 'Order accepted for fulfillment',
            $from === OrderStatus::Processing && $to === OrderStatus::Shipped => 'Order handed to carrier',
            $from === OrderStatus::Shipped && $to === OrderStatus::Delivered => 'Order delivered and payment collected',
            $to === OrderStatus::Cancelled => 'Order cancelled by administrator',
            default => "Order status changed to {$to->value}",
        };
    }

    private function resolveNote(?string $note, string $default): string
    {
        if ($note === null) {
            return $default;
        }

        $note = trim($note);

        return $note === '' ? $default : $note;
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
