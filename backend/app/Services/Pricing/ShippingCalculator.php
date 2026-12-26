<?php

declare(strict_types=1);

namespace App\Services\Pricing;

/**
 * Single source of truth for the flat-rate / free-shipping rule used by cart
 * previews, checkout, and tests.
 */
final class ShippingCalculator
{
    public function shippingCents(int $availableSubtotalCents): int
    {
        if ($availableSubtotalCents <= 0) {
            return 0;
        }

        $threshold = (int) config('commerce.free_shipping_threshold_cents');

        if ($availableSubtotalCents >= $threshold) {
            return 0;
        }

        return (int) config('commerce.shipping_flat_cents');
    }

    public function totalCents(int $availableSubtotalCents): int
    {
        return $availableSubtotalCents + $this->shippingCents($availableSubtotalCents);
    }
}
