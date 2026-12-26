<?php

declare(strict_types=1);

use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;

uses(RefreshDatabase::class);

/**
 * Seed a deterministic dashboard dataset around 2026-12-23 12:00 UTC.
 *
 * @return array{
 *     admin: User,
 *     lamp: Product,
 *     mug: Product,
 *     vase: Product,
 *     throw: Product,
 *     aster: Product,
 *     orders: array<string, Order>
 * }
 */
function seedDashboardDataset(): array
{
    $admin = User::factory()->admin()->create(['name' => 'Veyra Admin']);
    $maya = User::factory()->create(['name' => 'Maya Collins']);
    $liam = User::factory()->create(['name' => 'Liam Chen']);
    User::factory()->inactive()->create(['name' => 'Noor Haddad']);

    $lamp = Product::factory()->create([
        'name' => 'Aria Desk Lamp',
        'sku' => 'VEY-LGT-001',
        'stock_quantity' => 10,
    ]);
    $mug = Product::factory()->create([
        'name' => 'Ceramic Mug',
        'sku' => 'VEY-HOM-002',
        'stock_quantity' => 5,
    ]);
    $throw = Product::factory()->create([
        'name' => 'Linen Throw',
        'sku' => 'VEY-HOM-004',
        'stock_quantity' => 2,
    ]);
    $vase = Product::factory()->create([
        'name' => 'Glass Vase',
        'sku' => 'VEY-HOM-007',
        'stock_quantity' => 0,
    ]);
    $aster = Product::factory()->create([
        'name' => 'Aster Candle',
        'sku' => 'VEY-HOM-011',
        'stock_quantity' => 2,
    ]);
    Product::factory()->create([
        'name' => 'Notebook',
        'sku' => 'VEY-STA-001',
        'stock_quantity' => 6,
    ]);
    Product::factory()->inactive()->create([
        'name' => 'Retired Poster',
        'sku' => 'VEY-OLD-001',
        'stock_quantity' => 1,
    ]);

    $at = static fn (string $value): Carbon => Carbon::parse($value, 'UTC');

    $orders = [
        'o1' => Order::factory()->delivered()->create([
            'user_id' => $maya->id,
            'total_cents' => 25900,
            'placed_at' => $at('2026-12-17 10:00:00'),
        ]),
        'o2' => Order::factory()->pending()->create([
            'user_id' => $liam->id,
            'total_cents' => 5000,
            'placed_at' => $at('2026-12-17 18:00:00'),
        ]),
        'o3' => Order::factory()->processing()->create([
            'user_id' => $maya->id,
            'total_cents' => 12900,
            'placed_at' => $at('2026-12-19 09:00:00'),
        ]),
        'o4' => Order::factory()->shipped()->create([
            'user_id' => $liam->id,
            'total_cents' => 15900,
            'placed_at' => $at('2026-12-20 09:00:00'),
        ]),
        'cancelled' => Order::factory()->cancelled()->create([
            'user_id' => $maya->id,
            'total_cents' => 50000,
            'placed_at' => $at('2026-12-21 09:00:00'),
        ]),
        'o5' => Order::factory()->delivered()->create([
            'user_id' => $maya->id,
            'total_cents' => 20000,
            'placed_at' => $at('2026-12-22 09:00:00'),
        ]),
        'o6' => Order::factory()->pending()->create([
            'user_id' => $liam->id,
            'total_cents' => 18800,
            'placed_at' => $at('2026-12-22 15:00:00'),
        ]),
        'o7' => Order::factory()->pending()->create([
            'user_id' => $maya->id,
            'total_cents' => 25800,
            'placed_at' => $at('2026-12-23 10:15:00'),
        ]),
        'old' => Order::factory()->pending()->create([
            'user_id' => $maya->id,
            'total_cents' => 99999,
            'placed_at' => $at('2026-12-16 23:59:59'),
        ]),
    ];

    $item = static function (Order $order, array $attributes): void {
        OrderItem::factory()->create(array_merge(['order_id' => $order->id], $attributes));
    };

    // In-period items.
    $item($orders['o1'], [
        'product_id' => $lamp->id, 'product_name' => 'Aria Desk Lamp', 'product_sku' => 'VEY-LGT-001',
        'quantity' => 2, 'unit_price_cents' => 12900, 'line_total_cents' => 25800,
    ]);
    $item($orders['o2'], [
        'product_id' => $throw->id, 'product_name' => 'Linen Throw', 'product_sku' => 'VEY-HOM-004',
        'quantity' => 1, 'unit_price_cents' => 5000, 'line_total_cents' => 5000,
    ]);
    $item($orders['o3'], [
        'product_id' => $lamp->id, 'product_name' => 'Aria Desk Lamp', 'product_sku' => 'VEY-LGT-001',
        'quantity' => 1, 'unit_price_cents' => 12900, 'line_total_cents' => 12900,
    ]);
    $item($orders['o3'], [
        'product_id' => null, 'product_name' => 'Alpha Pin', 'product_sku' => 'VEY-ACC-001',
        'quantity' => 1, 'unit_price_cents' => 1000, 'line_total_cents' => 1000,
    ]);
    $item($orders['o4'], [
        'product_id' => $vase->id, 'product_name' => 'Glass Vase', 'product_sku' => 'VEY-HOM-007',
        'quantity' => 1, 'unit_price_cents' => 15900, 'line_total_cents' => 15900,
    ]);
    // Cancelled order items are excluded from top products.
    $item($orders['cancelled'], [
        'product_id' => $lamp->id, 'product_name' => 'Aria Desk Lamp', 'product_sku' => 'VEY-LGT-001',
        'quantity' => 10, 'unit_price_cents' => 12900, 'line_total_cents' => 129000,
    ]);
    $item($orders['o5'], [
        'product_id' => $mug->id, 'product_name' => 'Ceramic Mug', 'product_sku' => 'VEY-HOM-002',
        'quantity' => 2, 'unit_price_cents' => 10000, 'line_total_cents' => 20000,
    ]);
    $item($orders['o5'], [
        'product_id' => null, 'product_name' => 'Wall Clock', 'product_sku' => 'VEY-HOM-010',
        'quantity' => 1, 'unit_price_cents' => 20000, 'line_total_cents' => 20000,
    ]);
    $item($orders['o6'], [
        'product_id' => $throw->id, 'product_name' => 'Linen Throw', 'product_sku' => 'VEY-HOM-004',
        'quantity' => 2, 'unit_price_cents' => 5000, 'line_total_cents' => 10000,
    ]);
    $item($orders['o7'], [
        'product_id' => $lamp->id, 'product_name' => 'Aria Desk Lamp', 'product_sku' => 'VEY-LGT-001',
        'quantity' => 2, 'unit_price_cents' => 12900, 'line_total_cents' => 25800,
    ]);
    // Items outside the 7-day window are excluded from period aggregates.
    $item($orders['old'], [
        'product_id' => null, 'product_name' => 'Alpha Pin', 'product_sku' => 'VEY-ACC-001',
        'quantity' => 1, 'unit_price_cents' => 1000, 'line_total_cents' => 1000,
    ]);

    return [
        'admin' => $admin,
        'lamp' => $lamp,
        'mug' => $mug,
        'vase' => $vase,
        'throw' => $throw,
        'aster' => $aster,
        'orders' => $orders,
    ];
}

it('returns dashboard metrics for the default 30-day period', function (): void {
    $this->travelTo(Carbon::parse('2026-12-23 12:00:00', 'UTC'));
    $data = seedDashboardDataset();

    // 30-day window: 2026-11-24 through 2026-12-23, includes the 12-16 order.
    $response = $this->loginAs($data['admin'])->fromSpa()->getJson('/api/v1/admin/dashboard')
        ->assertOk()
        ->assertJsonPath('data.period', 30)
        ->assertJsonPath('data.currency', 'USD')
        ->assertJsonPath('data.generated_at', '2026-12-23T12:00:00.000000Z')
        ->assertJsonCount(30, 'data.sales_series')
        ->assertJsonPath('data.sales_series.0.date', '2026-11-24')
        ->assertJsonPath('data.sales_series.29.date', '2026-12-23');

    // Period=30 totals include o1..o7 plus the 12-16 order.
    $response->assertJsonPath('data.summary.revenue_cents', 224299)
        ->assertJsonPath('data.summary.orders_count', 8)
        ->assertJsonPath('data.summary.average_order_value_cents', 28037)
        ->assertJsonPath('data.summary.pending_orders_count', 4)
        ->assertJsonPath('data.summary.customers_count', 3)
        ->assertJsonPath('data.summary.low_stock_products_count', 4);

    // Sales series excludes the cancelled order and fills zero days.
    $series = $response->json('data.sales_series');
    $byDate = [];

    if (is_array($series)) {
        foreach ($series as $entry) {
            if (is_array($entry) && is_string($entry['date'] ?? null)) {
                $byDate[$entry['date']] = $entry;
            }
        }
    }

    expect($byDate['2026-12-16'] ?? null)->toBe(['date' => '2026-12-16', 'revenue_cents' => 99999, 'orders_count' => 1]);
    expect($byDate['2026-12-17'] ?? null)->toBe(['date' => '2026-12-17', 'revenue_cents' => 30900, 'orders_count' => 2]);
    expect($byDate['2026-12-18'] ?? null)->toBe(['date' => '2026-12-18', 'revenue_cents' => 0, 'orders_count' => 0]);
    expect($byDate['2026-12-21'] ?? null)->toBe(['date' => '2026-12-21', 'revenue_cents' => 0, 'orders_count' => 0]);
    expect($byDate['2026-12-22'] ?? null)->toBe(['date' => '2026-12-22', 'revenue_cents' => 38800, 'orders_count' => 2]);
    expect($byDate['2026-12-23'] ?? null)->toBe(['date' => '2026-12-23', 'revenue_cents' => 25800, 'orders_count' => 1]);

    // Top products: top five snapshots by units sold. The 30-day window also
    // includes the 12-16 order, so Alpha Pin reaches two units and pushes the
    // one-unit Glass Vase out of the top five.
    expect($response->json('data.top_products'))->toBe([
        ['product_id' => $data['lamp']->id, 'name' => 'Aria Desk Lamp', 'sku' => 'VEY-LGT-001', 'units_sold' => 5, 'revenue_cents' => 64500],
        ['product_id' => $data['throw']->id, 'name' => 'Linen Throw', 'sku' => 'VEY-HOM-004', 'units_sold' => 3, 'revenue_cents' => 15000],
        ['product_id' => $data['mug']->id, 'name' => 'Ceramic Mug', 'sku' => 'VEY-HOM-002', 'units_sold' => 2, 'revenue_cents' => 20000],
        ['product_id' => null, 'name' => 'Alpha Pin', 'sku' => 'VEY-ACC-001', 'units_sold' => 2, 'revenue_cents' => 2000],
        ['product_id' => null, 'name' => 'Wall Clock', 'sku' => 'VEY-HOM-010', 'units_sold' => 1, 'revenue_cents' => 20000],
    ]);

    // Low stock: active products at or below threshold, ordered by stock then name.
    expect($response->json('data.low_stock'))->toBe([
        ['id' => $data['vase']->id, 'name' => 'Glass Vase', 'sku' => 'VEY-HOM-007', 'stock_quantity' => 0, 'threshold' => 5],
        ['id' => $data['aster']->id, 'name' => 'Aster Candle', 'sku' => 'VEY-HOM-011', 'stock_quantity' => 2, 'threshold' => 5],
        ['id' => $data['throw']->id, 'name' => 'Linen Throw', 'sku' => 'VEY-HOM-004', 'stock_quantity' => 2, 'threshold' => 5],
        ['id' => $data['mug']->id, 'name' => 'Ceramic Mug', 'sku' => 'VEY-HOM-002', 'stock_quantity' => 5, 'threshold' => 5],
    ]);
});

it('returns the 7-day dashboard with exact KPIs, recent orders, top products, and low stock', function (): void {
    $this->travelTo(Carbon::parse('2026-12-23 12:00:00', 'UTC'));
    $data = seedDashboardDataset();

    $response = $this->loginAs($data['admin'])->fromSpa()->getJson('/api/v1/admin/dashboard?period=7')
        ->assertOk()
        ->assertJsonPath('data.period', 7)
        ->assertJsonPath('data.currency', 'USD')
        ->assertJsonPath('data.generated_at', '2026-12-23T12:00:00.000000Z')
        ->assertJsonCount(7, 'data.sales_series')
        ->assertJsonPath('data.summary.revenue_cents', 124300)
        ->assertJsonPath('data.summary.orders_count', 7)
        ->assertJsonPath('data.summary.average_order_value_cents', 17757)
        ->assertJsonPath('data.summary.pending_orders_count', 4)
        ->assertJsonPath('data.summary.customers_count', 3)
        ->assertJsonPath('data.summary.low_stock_products_count', 4);

    // One zero-filled entry per day, ascending, with cancelled orders excluded.
    expect($response->json('data.sales_series'))->toBe([
        ['date' => '2026-12-17', 'revenue_cents' => 30900, 'orders_count' => 2],
        ['date' => '2026-12-18', 'revenue_cents' => 0, 'orders_count' => 0],
        ['date' => '2026-12-19', 'revenue_cents' => 12900, 'orders_count' => 1],
        ['date' => '2026-12-20', 'revenue_cents' => 15900, 'orders_count' => 1],
        ['date' => '2026-12-21', 'revenue_cents' => 0, 'orders_count' => 0],
        ['date' => '2026-12-22', 'revenue_cents' => 38800, 'orders_count' => 2],
        ['date' => '2026-12-23', 'revenue_cents' => 25800, 'orders_count' => 1],
    ]);

    // Recent orders are the five newest overall, including cancelled ones.
    $recent = $response->json('data.recent_orders');

    expect(array_column($recent, 'id'))->toBe([
        $data['orders']['o7']->id,
        $data['orders']['o6']->id,
        $data['orders']['o5']->id,
        $data['orders']['cancelled']->id,
        $data['orders']['o4']->id,
    ]);

    expect($recent[0])->toBe([
        'id' => $data['orders']['o7']->id,
        'order_number' => $data['orders']['o7']->order_number,
        'customer_name' => 'Maya Collins',
        'status' => 'pending',
        'payment_status' => 'pending',
        'total_cents' => 25800,
        'placed_at' => '2026-12-23T10:15:00.000000Z',
    ]);
    expect($recent[3]['status'])->toBe('cancelled');
    expect($recent[3]['total_cents'])->toBe(50000);

    expect($response->json('data.top_products'))->toBe([
        ['product_id' => $data['lamp']->id, 'name' => 'Aria Desk Lamp', 'sku' => 'VEY-LGT-001', 'units_sold' => 5, 'revenue_cents' => 64500],
        ['product_id' => $data['throw']->id, 'name' => 'Linen Throw', 'sku' => 'VEY-HOM-004', 'units_sold' => 3, 'revenue_cents' => 15000],
        ['product_id' => $data['mug']->id, 'name' => 'Ceramic Mug', 'sku' => 'VEY-HOM-002', 'units_sold' => 2, 'revenue_cents' => 20000],
        ['product_id' => null, 'name' => 'Wall Clock', 'sku' => 'VEY-HOM-010', 'units_sold' => 1, 'revenue_cents' => 20000],
        ['product_id' => $data['vase']->id, 'name' => 'Glass Vase', 'sku' => 'VEY-HOM-007', 'units_sold' => 1, 'revenue_cents' => 15900],
    ]);
});

it('returns one series entry per day for the 90-day period', function (): void {
    $this->travelTo(Carbon::parse('2026-12-23 12:00:00', 'UTC'));
    $data = seedDashboardDataset();

    $this->loginAs($data['admin'])->fromSpa()->getJson('/api/v1/admin/dashboard?period=90')
        ->assertOk()
        ->assertJsonPath('data.period', 90)
        ->assertJsonCount(90, 'data.sales_series')
        ->assertJsonPath('data.sales_series.0.date', '2026-09-25')
        ->assertJsonPath('data.sales_series.0.revenue_cents', 0)
        ->assertJsonPath('data.sales_series.89.date', '2026-12-23')
        ->assertJsonPath('data.summary.revenue_cents', 224299)
        ->assertJsonPath('data.summary.orders_count', 8);
});

it('returns zeroed metrics when there is no commerce data', function (): void {
    $this->travelTo(Carbon::parse('2026-12-23 12:00:00', 'UTC'));
    $admin = User::factory()->admin()->create();

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/dashboard?period=7')
        ->assertOk()
        ->assertJsonPath('data.period', 7)
        ->assertJsonPath('data.summary.revenue_cents', 0)
        ->assertJsonPath('data.summary.orders_count', 0)
        ->assertJsonPath('data.summary.average_order_value_cents', 0)
        ->assertJsonPath('data.summary.pending_orders_count', 0)
        ->assertJsonPath('data.summary.customers_count', 0)
        ->assertJsonPath('data.summary.low_stock_products_count', 0)
        ->assertJsonCount(7, 'data.sales_series')
        ->assertJsonPath('data.recent_orders', [])
        ->assertJsonPath('data.top_products', [])
        ->assertJsonPath('data.low_stock', [])
        ->assertJsonPath('data.sales_series.0', ['date' => '2026-12-17', 'revenue_cents' => 0, 'orders_count' => 0]);
});

it('validates the dashboard period parameter', function (string $query): void {
    $admin = User::factory()->admin()->create();

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/dashboard?'.$query)
        ->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonValidationErrors(['period']);
})->with([
    'zero' => ['period=0'],
    'one' => ['period=1'],
    'fourteen' => ['period=14'],
    'ninety-one' => ['period=91'],
    'text' => ['period=thirty'],
    'decimal' => ['period=7.5'],
    'array' => ['period[]=7'],
]);
