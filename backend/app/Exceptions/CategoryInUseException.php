<?php

declare(strict_types=1);

namespace App\Exceptions;

final class CategoryInUseException extends BusinessException
{
    public function __construct()
    {
        parent::__construct(
            message: 'This category cannot be deleted while products still reference it.',
            errorCode: 'category_in_use',
            status: 409,
        );
    }
}
