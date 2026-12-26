<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Enums\OrderStatus;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Models\Order;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Order>
 */
class OrderFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $subtotal = fake()->numberBetween(2000, 30000);
        $shipping = $subtotal >= 10000 ? 0 : 800;

        return [
            'order_number' => 'VY-'.Str::upper((string) Str::ulid()),
            'user_id' => User::factory(),
            'status' => OrderStatus::Pending,
            'payment_status' => PaymentStatus::Pending,
            'payment_method' => PaymentMethod::Cod,
            'shipping_name' => fake()->name(),
            'shipping_phone' => '+1 555 010 '.fake()->numerify('####'),
            'shipping_address_line1' => fake()->streetAddress(),
            'shipping_address_line2' => null,
            'shipping_city' => fake()->city(),
            'shipping_state' => fake()->randomElement(['OR', 'CA', 'WA', 'NY', 'TX']),
            'shipping_postal_code' => fake()->postcode(),
            'shipping_country' => 'US',
            'customer_note' => null,
            'subtotal_cents' => $subtotal,
            'shipping_total_cents' => $shipping,
            'total_cents' => $subtotal + $shipping,
            'placed_at' => now(),
        ];
    }

    public function pending(): static
    {
        return $this->state(fn (): array => [
            'status' => OrderStatus::Pending,
            'payment_status' => PaymentStatus::Pending,
        ]);
    }

    public function processing(): static
    {
        return $this->state(fn (): array => [
            'status' => OrderStatus::Processing,
            'payment_status' => PaymentStatus::Pending,
        ]);
    }

    public function shipped(): static
    {
        return $this->state(fn (): array => [
            'status' => OrderStatus::Shipped,
            'payment_status' => PaymentStatus::Pending,
        ]);
    }

    public function delivered(): static
    {
        return $this->state(fn (): array => [
            'status' => OrderStatus::Delivered,
            'payment_status' => PaymentStatus::Paid,
        ]);
    }

    public function cancelled(): static
    {
        return $this->state(fn (): array => [
            'status' => OrderStatus::Cancelled,
            'payment_status' => PaymentStatus::Pending,
        ]);
    }
}
