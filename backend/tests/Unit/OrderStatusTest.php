<?php

declare(strict_types=1);

use App\Enums\OrderStatus;

it('allows only the documented status transitions', function (OrderStatus $from, OrderStatus $to, bool $allowed): void {
    expect($from->canTransitionTo($to))->toBe($allowed);
})->with([
    'pending to processing' => [OrderStatus::Pending, OrderStatus::Processing, true],
    'pending to cancelled' => [OrderStatus::Pending, OrderStatus::Cancelled, true],
    'pending to shipped' => [OrderStatus::Pending, OrderStatus::Shipped, false],
    'pending to delivered' => [OrderStatus::Pending, OrderStatus::Delivered, false],
    'pending to pending' => [OrderStatus::Pending, OrderStatus::Pending, false],
    'processing to shipped' => [OrderStatus::Processing, OrderStatus::Shipped, true],
    'processing to cancelled' => [OrderStatus::Processing, OrderStatus::Cancelled, true],
    'processing to delivered' => [OrderStatus::Processing, OrderStatus::Delivered, false],
    'processing to pending' => [OrderStatus::Processing, OrderStatus::Pending, false],
    'shipped to delivered' => [OrderStatus::Shipped, OrderStatus::Delivered, true],
    'shipped to cancelled' => [OrderStatus::Shipped, OrderStatus::Cancelled, false],
    'shipped to processing' => [OrderStatus::Shipped, OrderStatus::Processing, false],
    'delivered to delivered' => [OrderStatus::Delivered, OrderStatus::Delivered, false],
    'delivered to cancelled' => [OrderStatus::Delivered, OrderStatus::Cancelled, false],
    'cancelled to cancelled' => [OrderStatus::Cancelled, OrderStatus::Cancelled, false],
    'cancelled to pending' => [OrderStatus::Cancelled, OrderStatus::Pending, false],
]);

it('treats delivered and cancelled as final states', function (): void {
    expect(OrderStatus::Delivered->isFinal())->toBeTrue();
    expect(OrderStatus::Cancelled->isFinal())->toBeTrue();
    expect(OrderStatus::Pending->isFinal())->toBeFalse();
    expect(OrderStatus::Processing->isFinal())->toBeFalse();
    expect(OrderStatus::Shipped->isFinal())->toBeFalse();
});
