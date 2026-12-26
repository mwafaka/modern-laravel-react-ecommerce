<?php

declare(strict_types=1);

namespace App\Services\Cart;

use App\Exceptions\InsufficientStockException;
use App\Models\Cart;
use App\Models\CartItem;
use App\Models\Product;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;

final class CartService
{
    public const int MAX_LINE_QUANTITY = 99;

    /**
     * Return the caller's cart (lazily created) with items ready for display.
     */
    public function view(User $user): Cart
    {
        $cart = $this->getOrCreate($user);

        return $this->loadForResponse($cart);
    }

    /**
     * Add a product to the cart, summing quantities when a line already exists.
     */
    public function addItem(User $user, int $productId, int $quantity): Cart
    {
        $cartId = DB::transaction(function () use ($user, $productId, $quantity): int {
            $cart = $this->lockCart($user);
            $product = Product::query()->whereKey($productId)->lockForUpdate()->first();

            if (! $product instanceof Product) {
                throw InsufficientStockException::productUnavailable(null, 'product_id');
            }

            if (! $product->is_active || $product->stock_quantity <= 0) {
                throw InsufficientStockException::productUnavailable($product, 'product_id');
            }

            $existing = $cart->items()->where('product_id', $product->id)->first();
            $newQuantity = $quantity + ($existing instanceof CartItem ? $existing->quantity : 0);

            if ($newQuantity > self::MAX_LINE_QUANTITY) {
                throw InsufficientStockException::quantityExceedsMaximum($product, self::MAX_LINE_QUANTITY, 'quantity');
            }

            if ($newQuantity > $product->stock_quantity) {
                throw InsufficientStockException::quantityExceedsStock($product, 'quantity');
            }

            if ($existing instanceof CartItem) {
                $existing->quantity = $newQuantity;
                $existing->save();
            } else {
                $cart->items()->create([
                    'product_id' => $product->id,
                    'quantity' => $newQuantity,
                ]);
            }

            return $cart->id;
        });

        return $this->freshForResponse($cartId);
    }

    /**
     * Set the absolute quantity of an existing owned cart line.
     */
    public function updateItem(User $user, CartItem $cartItem, int $quantity): Cart
    {
        $cartId = DB::transaction(function () use ($user, $cartItem, $quantity): int {
            $cart = $this->lockCart($user);

            if ($cartItem->cart_id !== $cart->id) {
                throw new AuthorizationException('This action is unauthorized.');
            }

            $item = $cart->items()->whereKey($cartItem->id)->lockForUpdate()->first();

            if (! $item instanceof CartItem) {
                throw (new ModelNotFoundException)->setModel(CartItem::class, [$cartItem->id]);
            }

            $product = Product::query()->whereKey($item->product_id)->lockForUpdate()->first();

            if (! $product instanceof Product) {
                throw InsufficientStockException::productUnavailable(null, 'quantity');
            }

            if (! $product->is_active || $product->stock_quantity <= 0) {
                throw InsufficientStockException::productUnavailable($product, 'quantity');
            }

            if ($quantity > $product->stock_quantity) {
                throw InsufficientStockException::quantityExceedsStock($product, 'quantity');
            }

            $item->quantity = $quantity;
            $item->save();

            return $cart->id;
        });

        return $this->freshForResponse($cartId);
    }

    /**
     * Remove an owned cart line and return the refreshed cart.
     */
    public function removeItem(User $user, CartItem $cartItem): Cart
    {
        $cartId = DB::transaction(function () use ($user, $cartItem): int {
            $cart = $this->lockCart($user);

            if ($cartItem->cart_id !== $cart->id) {
                throw new AuthorizationException('This action is unauthorized.');
            }

            $cart->items()->whereKey($cartItem->id)->delete();

            return $cart->id;
        });

        return $this->freshForResponse($cartId);
    }

    private function getOrCreate(User $user): Cart
    {
        return Cart::query()->firstOrCreate(['user_id' => $user->id]);
    }

    /**
     * Resolve and lock the caller's cart row inside the current transaction.
     */
    private function lockCart(User $user): Cart
    {
        $cart = $this->getOrCreate($user);

        return Cart::query()->whereKey($cart->id)->lockForUpdate()->firstOrFail();
    }

    private function loadForResponse(Cart $cart): Cart
    {
        return $cart->load(['items.product.images']);
    }

    private function freshForResponse(int $cartId): Cart
    {
        return Cart::query()
            ->with(['items.product.images'])
            ->findOrFail($cartId);
    }
}
