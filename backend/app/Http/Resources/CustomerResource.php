<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\User;
use Carbon\CarbonImmutable;
use DateTimeInterface;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read User $resource
 */
class CustomerResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $customer = $this->resource;
        $ordersCount = $customer->getAttribute('orders_count');
        $totalSpent = $customer->getAttribute('total_spent_cents');

        return [
            'id' => $customer->id,
            'name' => $customer->name,
            'email' => $customer->email,
            'is_active' => $customer->is_active,
            'orders_count' => is_numeric($ordersCount) ? (int) $ordersCount : 0,
            'total_spent_cents' => is_numeric($totalSpent) ? (int) $totalSpent : 0,
            'last_order_at' => self::isoTimestamp($customer->getAttribute('last_order_at')),
            'created_at' => $customer->created_at?->toISOString(),
        ];
    }

    private static function isoTimestamp(mixed $value): ?string
    {
        if ($value instanceof DateTimeInterface) {
            return CarbonImmutable::instance($value)->toISOString();
        }

        if (is_string($value) && $value !== '') {
            return CarbonImmutable::parse($value, 'UTC')->toISOString();
        }

        return null;
    }
}
