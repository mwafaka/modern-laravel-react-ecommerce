<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Order;
use App\Models\User;

class OrderPolicy
{
    /**
     * Customers may view their own orders; admins may view any order.
     */
    public function view(User $user, Order $order): bool
    {
        return $user->isAdmin() || $order->user_id === $user->id;
    }

    /**
     * Customers may cancel their own orders. Whether the current status allows
     * cancellation is a business rule enforced by OrderService (409).
     */
    public function cancel(User $user, Order $order): bool
    {
        return $order->user_id === $user->id;
    }

    /**
     * Only administrators may change an order's status or record admin notes.
     */
    public function updateStatus(User $user, Order $order): bool
    {
        return $user->isAdmin();
    }
}
