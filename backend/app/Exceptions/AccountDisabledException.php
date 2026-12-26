<?php

declare(strict_types=1);

namespace App\Exceptions;

class AccountDisabledException extends BusinessException
{
    public function __construct()
    {
        parent::__construct(
            message: 'This account has been disabled. Please contact support.',
            errorCode: 'account_disabled',
            status: 403,
        );
    }
}
