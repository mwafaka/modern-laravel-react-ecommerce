<?php

declare(strict_types=1);

namespace App\Exceptions;

final class CartEmptyException extends BusinessException
{
    public function __construct()
    {
        parent::__construct(
            message: 'Your cart is empty.',
            errorCode: 'cart_empty',
            status: 409,
        );
    }
}
