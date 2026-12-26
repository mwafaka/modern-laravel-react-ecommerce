<?php

declare(strict_types=1);

namespace App\Exceptions;

use App\Enums\OrderStatus;

final class InvalidOrderTransitionException extends BusinessException
{
    public function __construct(OrderStatus $from, OrderStatus $to)
    {
        parent::__construct(
            message: "Orders cannot transition from \"{$from->value}\" to \"{$to->value}\".",
            errorCode: 'invalid_order_transition',
            status: 409,
        );
    }
}
