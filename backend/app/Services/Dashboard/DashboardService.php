<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use App\Enums\OrderStatus;
use App\Enums\UserRole;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

/**
 * Aggregate SQL for the admin dashboard. Revenue and order counts include only
 * non-cancelled orders; dates are UTC calendar days including today.
 */
final class DashboardService
{
    /**
     * @return array{
     *     period: int,
     *     currency: string,
     *     generated_at: string,
     *     summary: array{
     *         revenue_cents: int,
     *         orders_count: int,
     *         average_order_value_cents: int,
     *         pending_orders_count: int,
     *         customers_count: int,
     *         low_stock_products_count: int
     *     },
     *     sales_series: list<array{date: string, revenue_cents: int, orders_count: int}>,
     *     recent_orders: list<array{
     *         id: int,
     *         order_number: string,
     *         customer_name: string,
     *         status: string,
     *         payment_status: string,
     *         total_cents: int,
     *         placed_at: string
     *     }>,
     *     top_products: list<array{
     *         product_id: int|null,
     *         name: string,
     *         sku: string,
     *         units_sold: int,
     *         revenue_cents: int
     *     }>,
     *     low_stock: list<array{
     *         id: int,
     *         name: string,
     *         sku: string,
     *         stock_quantity: int,
     *         threshold: int
     *     }>
     * }
     */
    public function metrics(int $periodDays): array
    {
        $now = CarbonImmutable::now('UTC');
        $today = $now->startOfDay();
        $start = $today->subDays($periodDays - 1);
        $endExclusive = $today->addDay();
        $threshold = (int) config('commerce.low_stock_threshold');

        $periodOrders = static function () use ($start, $endExclusive): Builder {
            return Order::query()
                ->where('status', '!=', OrderStatus::Cancelled->value)
                ->where('placed_at', '>=', $start)
                ->where('placed_at', '<', $endExclusive);
        };

        $totals = $periodOrders()
            ->selectRaw('COUNT(*) as aggregate_orders_count, COALESCE(SUM(total_cents), 0) as aggregate_revenue_cents')
            ->first();

        $revenueCents = 0;
        $ordersCount = 0;

        if ($totals instanceof Order) {
            $ordersCount = (int) $totals->getAttribute('aggregate_orders_count');
            $revenueCents = (int) $totals->getAttribute('aggregate_revenue_cents');
        }

        $averageOrderValue = $ordersCount > 0 ? (int) round($revenueCents / $ordersCount) : 0;

        /** @var array<string, array{revenue_cents: int, orders_count: int}> $byDay */
        $byDay = [];

        $dailyRows = $periodOrders()
            ->selectRaw('DATE(placed_at) as day, COUNT(*) as day_orders_count, COALESCE(SUM(total_cents), 0) as day_revenue_cents')
            ->groupByRaw('DATE(placed_at)')
            ->get();

        foreach ($dailyRows as $row) {
            $day = $row->getAttribute('day');

            if (! is_string($day) || $day === '') {
                continue;
            }

            $byDay[$day] = [
                'revenue_cents' => (int) $row->getAttribute('day_revenue_cents'),
                'orders_count' => (int) $row->getAttribute('day_orders_count'),
            ];
        }

        /** @var list<array{date: string, revenue_cents: int, orders_count: int}> $salesSeries */
        $salesSeries = [];

        for ($cursor = $start; $cursor->lt($endExclusive); $cursor = $cursor->addDay()) {
            $date = $cursor->format('Y-m-d');
            $salesSeries[] = [
                'date' => $date,
                'revenue_cents' => $byDay[$date]['revenue_cents'] ?? 0,
                'orders_count' => $byDay[$date]['orders_count'] ?? 0,
            ];
        }

        $pendingOrdersCount = Order::query()->where('status', OrderStatus::Pending->value)->count();
        $customersCount = User::query()->where('role', UserRole::Customer->value)->count();
        $lowStockProductsCount = Product::query()
            ->where('is_active', true)
            ->where('stock_quantity', '<=', $threshold)
            ->count();

        /** @var list<array{id: int, order_number: string, customer_name: string, status: string, payment_status: string, total_cents: int, placed_at: string}> $recentOrders */
        $recentOrders = [];

        $recentOrderModels = Order::query()
            ->with('user')
            ->orderByDesc('placed_at')
            ->orderByDesc('id')
            ->limit(5)
            ->get();

        foreach ($recentOrderModels as $order) {
            $recentOrders[] = [
                'id' => $order->id,
                'order_number' => $order->order_number,
                'customer_name' => $order->user->name,
                'status' => $order->status->value,
                'payment_status' => $order->payment_status->value,
                'total_cents' => $order->total_cents,
                'placed_at' => (string) $order->placed_at->toISOString(),
            ];
        }

        /** @var list<array{product_id: int|null, name: string, sku: string, units_sold: int, revenue_cents: int}> $topProducts */
        $topProducts = [];

        $topRows = OrderItem::query()
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->where('orders.status', '!=', OrderStatus::Cancelled->value)
            ->where('orders.placed_at', '>=', $start)
            ->where('orders.placed_at', '<', $endExclusive)
            ->selectRaw(
                'order_items.product_id as product_id, order_items.product_name as name, order_items.product_sku as sku, SUM(order_items.quantity) as units_sold, SUM(order_items.line_total_cents) as revenue_cents',
            )
            ->groupBy('order_items.product_id', 'order_items.product_name', 'order_items.product_sku')
            ->orderByDesc('units_sold')
            ->orderByDesc('revenue_cents')
            ->orderBy('order_items.product_name')
            ->limit(5)
            ->get();

        foreach ($topRows as $row) {
            $productId = $row->getAttribute('product_id');

            $topProducts[] = [
                'product_id' => is_numeric($productId) ? (int) $productId : null,
                'name' => (string) $row->getAttribute('name'),
                'sku' => (string) $row->getAttribute('sku'),
                'units_sold' => (int) $row->getAttribute('units_sold'),
                'revenue_cents' => (int) $row->getAttribute('revenue_cents'),
            ];
        }

        /** @var list<array{id: int, name: string, sku: string, stock_quantity: int, threshold: int}> $lowStock */
        $lowStock = [];

        $lowStockProducts = Product::query()
            ->where('is_active', true)
            ->where('stock_quantity', '<=', $threshold)
            ->orderBy('stock_quantity')
            ->orderBy('name')
            ->orderBy('id')
            ->limit(5)
            ->get();

        foreach ($lowStockProducts as $product) {
            $lowStock[] = [
                'id' => $product->id,
                'name' => $product->name,
                'sku' => $product->sku,
                'stock_quantity' => $product->stock_quantity,
                'threshold' => $threshold,
            ];
        }

        return [
            'period' => $periodDays,
            'currency' => (string) config('commerce.currency'),
            'generated_at' => (string) $now->toISOString(),
            'summary' => [
                'revenue_cents' => $revenueCents,
                'orders_count' => $ordersCount,
                'average_order_value_cents' => $averageOrderValue,
                'pending_orders_count' => $pendingOrdersCount,
                'customers_count' => $customersCount,
                'low_stock_products_count' => $lowStockProductsCount,
            ],
            'sales_series' => $salesSeries,
            'recent_orders' => $recentOrders,
            'top_products' => $topProducts,
            'low_stock' => $lowStock,
        ];
    }
}
