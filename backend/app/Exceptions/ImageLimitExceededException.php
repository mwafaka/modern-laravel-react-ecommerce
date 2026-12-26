<?php

declare(strict_types=1);

namespace App\Exceptions;

final class ImageLimitExceededException extends BusinessException
{
    public function __construct(int $maximum)
    {
        parent::__construct(
            message: "A product may have at most {$maximum} images.",
            errorCode: 'image_limit_reached',
            status: 409,
        );
    }
}
