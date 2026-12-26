<?php

declare(strict_types=1);

namespace App\Services\Customers;

use App\Enums\OrderStatus;
use App\Enums\UserRole;
use App\Models\Order;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;

/**
 * Admin customer directory. Only customer-role accounts are in scope; stats
 * exclude cancelled orders.
 */
final class CustomerService
{
    /**
     * @param  array<string, mixed>  $filters
     * @return LengthAwarePaginator<int, User>
     */
    public function adminList(array $filters): LengthAwarePaginator
    {
        $search = $this->nullableString($filters['search'] ?? null);
        $status = is_string($filters['status'] ?? null) ? $filters['status'] : null;
        $sort = is_string($filters['sort'] ?? null) ? $filters['sort'] : 'newest';
        $page = (int) ($filters['page'] ?? 1);
        $perPage = (int) ($filters['per_page'] ?? 20);

        $notCancelled = static fn (Builder $query): Builder => $query->where('status', '!=', OrderStatus::Cancelled->value);

        $query = User::query()
            ->where('role', UserRole::Customer->value)
            ->withCount(['orders as orders_count' => $notCancelled])
            ->withSum(['orders as total_spent_cents' => $notCancelled], 'total_cents')
            ->withMax(['orders as last_order_at' => $notCancelled], 'placed_at');

        if ($search !== null) {
            $query->where(function (Builder $query) use ($search): void {
                $query->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        if ($status === 'active') {
            $query->where('is_active', true);
        } elseif ($status === 'inactive') {
            $query->where('is_active', false);
        }

        match ($sort) {
            'name_asc' => $query->orderBy('name')->orderBy('id'),
            'name_desc' => $query->orderByDesc('name')->orderByDesc('id'),
            default => $query->orderByDesc('created_at')->orderByDesc('id'),
        };

        return $query->paginate($perPage, ['*'], 'page', $page)->withQueryString();
    }

    public function adminDetail(User $customer): User
    {
        return $this->loadDetail($customer);
    }

    public function setActive(User $customer, bool $isActive): User
    {
        $customer->is_active = $isActive;
        $customer->save();

        return $this->loadDetail($customer->refresh());
    }

    private function loadDetail(User $customer): User
    {
        $stats = Order::query()
            ->where('user_id', $customer->id)
            ->where('status', '!=', OrderStatus::Cancelled->value)
            ->selectRaw(
                'COUNT(*) as aggregate_orders_count, COALESCE(SUM(total_cents), 0) as aggregate_total_spent_cents, MAX(placed_at) as aggregate_last_order_at',
            )
            ->first();

        if ($stats instanceof Order) {
            $lastOrderAt = $stats->getAttribute('aggregate_last_order_at');

            $customer->setAttribute('orders_count', (int) $stats->getAttribute('aggregate_orders_count'));
            $customer->setAttribute('total_spent_cents', (int) $stats->getAttribute('aggregate_total_spent_cents'));
            $customer->setAttribute('last_order_at', is_string($lastOrderAt) ? $lastOrderAt : null);
        } else {
            $customer->setAttribute('orders_count', 0);
            $customer->setAttribute('total_spent_cents', 0);
            $customer->setAttribute('last_order_at', null);
        }

        $recentOrders = Order::query()
            ->where('user_id', $customer->id)
            ->with(['user', 'items'])
            ->orderByDesc('placed_at')
            ->orderByDesc('id')
            ->limit(5)
            ->get();

        $customer->setRelation('recentOrders', $recentOrders);

        return $customer;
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
