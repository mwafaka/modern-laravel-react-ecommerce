<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\CartItem;
use App\Models\User;

class CartItemPolicy
{
    public function update(User $user, CartItem $cartItem): bool
    {
        return $this->owns($user, $cartItem);
    }

    public function delete(User $user, CartItem $cartItem): bool
    {
        return $this->owns($user, $cartItem);
    }

    private function owns(User $user, CartItem $cartItem): bool
    {
        $cartItem->loadMissing('cart');

        return $cartItem->cart->user_id === $user->id;
    }
}
