<?php

declare(strict_types=1);

namespace App\Exceptions;

use App\Models\Product;

/**
 * Raised when a cart or checkout request conflicts with current availability
 * or stock. The store is authoritative; clients never reserve quantities.
 */
final class InsufficientStockException extends BusinessException
{
    /**
     * @param  array<string, list<string>>  $errors
     */
    public function __construct(string $message, array $errors = [])
    {
        parent::__construct($message, 'insufficient_stock', 409, $errors);
    }

    public static function productUnavailable(?Product $product = null, string $field = 'product_id'): self
    {
        $message = $product instanceof Product
            ? "\"{$product->name}\" is no longer available."
            : 'This product is no longer available.';

        return new self($message, [$field => [$message]]);
    }

    public static function quantityExceedsStock(Product $product, string $field = 'quantity'): self
    {
        $available = max(0, $product->stock_quantity);

        if ($available === 0) {
            return self::productUnavailable($product, $field);
        }

        $message = "Only {$available} units of \"{$product->name}\" are available.";

        return new self($message, [$field => [$message]]);
    }

    public static function quantityExceedsMaximum(Product $product, int $maximum = 99, string $field = 'quantity'): self
    {
        $message = "A cart line for \"{$product->name}\" may not exceed {$maximum} units.";

        return new self($message, [$field => [$message]]);
    }

    /**
     * @param  list<string>  $messages
     */
    public static function forCartItems(array $messages): self
    {
        return new self('One or more items are no longer available.', ['items' => $messages]);
    }
}
