<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Enums\OrderStatus;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\UserRole;
use App\Models\Cart;
use App\Models\Category;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Local and demo data only. Refuses to run in production; use
 * `php artisan app:create-admin` to bootstrap a production administrator.
 */
class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    public const string DEMO_PASSWORD = 'password';

    public function run(): void
    {
        if (app()->environment('production')) {
            throw new RuntimeException(
                'The demo seeder is disabled in production. Run `php artisan app:create-admin` instead.',
            );
        }

        $admin = $this->seedUser('Veyra Admin', 'admin@veyra.test', UserRole::Admin);
        $customer = $this->seedUser('Maya Collins', 'customer@veyra.test', UserRole::Customer);

        $categories = $this->seedCategories();
        $products = $this->seedProducts($categories);

        if ($customer->orders()->doesntExist()) {
            $this->seedOrders($customer, $admin, $products);
            $this->seedCart($customer, $products);
        }
    }

    private function seedUser(string $name, string $email, UserRole $role): User
    {
        $user = User::query()->firstOrNew(['email' => $email]);

        if (! $user->exists) {
            $user->name = $name;
            $user->password = self::DEMO_PASSWORD;
        }

        $user->role = $role;
        $user->is_active = true;
        $user->save();

        return $user;
    }

    /**
     * @return array<string, Category>
     */
    private function seedCategories(): array
    {
        $definitions = [
            'lighting' => ['Lighting', 'Warm, considered light for desks, shelves, and bedside tables.'],
            'workspace' => ['Workspace', 'Tools and desk companions for focused, unhurried work.'],
            'home-textiles' => ['Home Textiles', 'Soft, natural fabrics that make a room feel lived in.'],
            'kitchen-dining' => ['Kitchen & Dining', 'Everyday pieces for slow mornings and shared meals.'],
            'accessories' => ['Accessories', 'Small carryalls and finishing touches for daily errands.'],
        ];

        $categories = [];

        foreach ($definitions as $slug => [$name, $description]) {
            $categories[$slug] = Category::query()->firstOrCreate(
                ['slug' => $slug],
                ['name' => $name, 'description' => $description],
            );
        }

        return $categories;
    }

    /**
     * @param  array<string, Category>  $categories
     * @return array<string, Product>
     */
    private function seedProducts(array $categories): array
    {
        $definitions = [
            [
                'category' => 'lighting',
                'name' => 'Aria Desk Lamp',
                'sku' => 'VEY-LGT-001',
                'description' => 'A softly diffused task light with a warm brass finish, made for focused evenings at the desk. Dimmable in three steps with a touch-sensitive base.',
                'price_cents' => 12900,
                'compare_at_price_cents' => 15900,
                'stock_quantity' => 24,
                'is_featured' => true,
            ],
            [
                'category' => 'lighting',
                'name' => 'Halo Pendant Light',
                'sku' => 'VEY-LGT-002',
                'description' => 'A hand-blown opal glass shade that spreads an even, glare-free glow over dining tables and kitchen islands. Suspends from a powder-coated steel canopy.',
                'price_cents' => 18900,
                'compare_at_price_cents' => null,
                'stock_quantity' => 12,
                'is_featured' => false,
            ],
            [
                'category' => 'lighting',
                'name' => 'Ember Table Candle',
                'sku' => 'VEY-LGT-003',
                'description' => 'A soy-coconut wax candle poured in a reusable stoneware vessel. Notes of cedar, smoked vanilla, and orange peel; roughly 45 hours of burn time.',
                'price_cents' => 3400,
                'compare_at_price_cents' => null,
                'stock_quantity' => 60,
                'is_featured' => false,
            ],
            [
                'category' => 'workspace',
                'name' => 'Folio Leather Notebook',
                'sku' => 'VEY-WRK-001',
                'description' => 'A refillable vegetable-tanned leather cover wrapped around 192 pages of fountain-pen-friendly dot grid paper. Develops a rich patina with daily use.',
                'price_cents' => 4800,
                'compare_at_price_cents' => null,
                'stock_quantity' => 45,
                'is_featured' => true,
            ],
            [
                'category' => 'workspace',
                'name' => 'Arc Pen Stand',
                'sku' => 'VEY-WRK-002',
                'description' => 'A weighted, turned-aluminium pen rest with a felt base that keeps your desk tidy without drawing attention. Fits most pens and pencils.',
                'price_cents' => 3900,
                'compare_at_price_cents' => null,
                'stock_quantity' => 8,
                'is_featured' => false,
            ],
            [
                'category' => 'workspace',
                'name' => 'Slate Desk Tray',
                'sku' => 'VEY-WRK-003',
                'description' => 'A shallow catch-all tray milled from honed slate for keys, glasses, and pocket contents. Every tray has its own natural veining.',
                'price_cents' => 5600,
                'compare_at_price_cents' => null,
                'stock_quantity' => 30,
                'is_featured' => false,
            ],
            [
                'category' => 'home-textiles',
                'name' => 'Linen Throw',
                'sku' => 'VEY-HOM-001',
                'description' => 'A generously sized, stonewashed European linen throw that gets softer with every wash. Finished with a hand-knotted fringe.',
                'price_cents' => 8900,
                'compare_at_price_cents' => null,
                'stock_quantity' => 3,
                'is_featured' => false,
            ],
            [
                'category' => 'home-textiles',
                'name' => 'Cloud Cotton Robe',
                'sku' => 'VEY-HOM-002',
                'description' => 'A plush, quick-drying cotton robe with a relaxed cut, deep pockets, and a woven waist tie. Woven in a family-run mill.',
                'price_cents' => 11900,
                'compare_at_price_cents' => 13900,
                'stock_quantity' => 18,
                'is_featured' => false,
            ],
            [
                'category' => 'home-textiles',
                'name' => 'Woven Floor Cushion',
                'sku' => 'VEY-HOM-003',
                'description' => 'A firm, hand-woven seagrass cushion for extra seating around low tables. Natural fibres may vary slightly in tone.',
                'price_cents' => 7400,
                'compare_at_price_cents' => null,
                'stock_quantity' => 0,
                'is_featured' => false,
            ],
            [
                'category' => 'kitchen-dining',
                'name' => 'Terra Stoneware Mug',
                'sku' => 'VEY-KIT-001',
                'description' => 'A generous 12oz stoneware mug glazed in a speckled terracotta finish. Dishwasher and microwave safe.',
                'price_cents' => 2800,
                'compare_at_price_cents' => null,
                'stock_quantity' => 80,
                'is_featured' => true,
            ],
            [
                'category' => 'kitchen-dining',
                'name' => 'Olive Wood Board',
                'sku' => 'VEY-KIT-002',
                'description' => 'A hand-finished serving board cut from a single piece of Mediterranean olive wood. Each board is one of a kind; hand wash only.',
                'price_cents' => 6400,
                'compare_at_price_cents' => null,
                'stock_quantity' => 15,
                'is_featured' => false,
            ],
            [
                'category' => 'accessories',
                'name' => 'Canvas Market Tote',
                'sku' => 'VEY-ACC-001',
                'description' => 'A sturdy 16oz organic cotton tote with reinforced handles and an interior pocket, sized for a week of groceries or a day at the market.',
                'price_cents' => 4200,
                'compare_at_price_cents' => null,
                'stock_quantity' => 40,
                'is_featured' => false,
            ],
        ];

        $products = [];

        foreach ($definitions as $definition) {
            $category = $categories[$definition['category']];

            $products[$definition['sku']] = Product::query()->firstOrCreate(
                ['sku' => $definition['sku']],
                [
                    'category_id' => $category->id,
                    'name' => $definition['name'],
                    'slug' => Str::slug($definition['name']),
                    'description' => $definition['description'],
                    'price_cents' => $definition['price_cents'],
                    'compare_at_price_cents' => $definition['compare_at_price_cents'],
                    'stock_quantity' => $definition['stock_quantity'],
                    'is_active' => true,
                    'is_featured' => $definition['is_featured'],
                ],
            );
        }

        return $products;
    }

    /**
     * @param  array<string, Product>  $products
     */
    private function seedOrders(User $customer, User $admin, array $products): void
    {
        $this->createOrder($customer, $admin, OrderStatus::Pending, [
            [$products['VEY-LGT-001'], 1],
            [$products['VEY-KIT-001'], 2],
        ], now()->subDay());

        $this->createOrder($customer, $admin, OrderStatus::Processing, [
            [$products['VEY-HOM-001'], 1],
            [$products['VEY-LGT-003'], 2],
        ], now()->subDays(3));

        $this->createOrder($customer, $admin, OrderStatus::Shipped, [
            [$products['VEY-WRK-001'], 1],
            [$products['VEY-WRK-002'], 1],
        ], now()->subDays(6));

        $this->createOrder($customer, $admin, OrderStatus::Delivered, [
            [$products['VEY-LGT-002'], 1],
            [$products['VEY-KIT-002'], 1],
        ], now()->subDays(10));

        $this->createOrder($customer, $admin, OrderStatus::Cancelled, [
            [$products['VEY-HOM-002'], 1],
        ], now()->subDays(14));
    }

    /**
     * @param  list<array{0: Product, 1: int}>  $lines
     */
    private function createOrder(
        User $customer,
        User $admin,
        OrderStatus $status,
        array $lines,
        Carbon $placedAt,
    ): void {
        $subtotal = 0;

        foreach ($lines as [$product, $quantity]) {
            $subtotal += $product->price_cents * $quantity;
        }

        $threshold = (int) config('commerce.free_shipping_threshold_cents');
        $shipping = $subtotal >= $threshold ? 0 : (int) config('commerce.shipping_flat_cents');

        $order = Order::query()->create([
            'order_number' => 'VY-'.Str::upper((string) Str::ulid()),
            'user_id' => $customer->id,
            'status' => $status,
            'payment_status' => $status === OrderStatus::Delivered ? PaymentStatus::Paid : PaymentStatus::Pending,
            'payment_method' => PaymentMethod::Cod,
            'shipping_name' => 'Maya Collins',
            'shipping_phone' => '+1 555 010 2040',
            'shipping_address_line1' => '48 Linden Street',
            'shipping_address_line2' => 'Apt 3B',
            'shipping_city' => 'Portland',
            'shipping_state' => 'OR',
            'shipping_postal_code' => '97205',
            'shipping_country' => 'US',
            'customer_note' => $status === OrderStatus::Pending ? 'Leave with the front desk if I am out.' : null,
            'subtotal_cents' => $subtotal,
            'shipping_total_cents' => $shipping,
            'total_cents' => $subtotal + $shipping,
            'placed_at' => $placedAt,
        ]);

        foreach ($lines as [$product, $quantity]) {
            $order->items()->create([
                'product_id' => $product->id,
                'product_name' => $product->name,
                'product_sku' => $product->sku,
                'product_image' => null,
                'unit_price_cents' => $product->price_cents,
                'quantity' => $quantity,
                'line_total_cents' => $product->price_cents * $quantity,
            ]);
        }

        $order->statusHistory()->create([
            'changed_by_id' => $customer->id,
            'from_status' => null,
            'to_status' => OrderStatus::Pending,
            'note' => 'Order placed',
        ]);

        if ($status === OrderStatus::Cancelled) {
            $order->statusHistory()->create([
                'changed_by_id' => $customer->id,
                'from_status' => OrderStatus::Pending,
                'to_status' => OrderStatus::Cancelled,
                'note' => 'Cancelled by customer',
            ]);

            return;
        }

        if (in_array($status, [OrderStatus::Processing, OrderStatus::Shipped, OrderStatus::Delivered], true)) {
            $order->statusHistory()->create([
                'changed_by_id' => $admin->id,
                'from_status' => OrderStatus::Pending,
                'to_status' => OrderStatus::Processing,
                'note' => 'Order accepted for fulfillment',
            ]);
        }

        if (in_array($status, [OrderStatus::Shipped, OrderStatus::Delivered], true)) {
            $order->statusHistory()->create([
                'changed_by_id' => $admin->id,
                'from_status' => OrderStatus::Processing,
                'to_status' => OrderStatus::Shipped,
                'note' => 'Handed to carrier, tracking VY123456789',
            ]);
        }

        if ($status === OrderStatus::Delivered) {
            $order->statusHistory()->create([
                'changed_by_id' => $admin->id,
                'from_status' => OrderStatus::Shipped,
                'to_status' => OrderStatus::Delivered,
                'note' => 'Delivered and payment collected',
            ]);
        }
    }

    /**
     * @param  array<string, Product>  $products
     */
    private function seedCart(User $customer, array $products): void
    {
        $cart = Cart::query()->firstOrCreate(['user_id' => $customer->id]);

        $cart->items()->firstOrCreate(
            ['product_id' => $products['VEY-LGT-001']->id],
            ['quantity' => 1],
        );

        $cart->items()->firstOrCreate(
            ['product_id' => $products['VEY-ACC-001']->id],
            ['quantity' => 2],
        );
    }
}
