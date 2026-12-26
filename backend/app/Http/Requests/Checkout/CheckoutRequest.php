<?php

declare(strict_types=1);

namespace App\Http\Requests\Checkout;

use App\Enums\PaymentMethod;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class CheckoutRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Only shipping details and the payment method are accepted. Prices,
     * totals, user IDs, statuses, and stock values are never validated or
     * read from this request.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'shipping_name' => ['required', 'string', 'max:120'],
            'shipping_phone' => ['required', 'string', 'max:30', 'regex:/^(?=.*\d)[0-9+\-().\s]+$/'],
            'shipping_address_line1' => ['required', 'string', 'max:180'],
            'shipping_address_line2' => ['nullable', 'string', 'max:180'],
            'shipping_city' => ['required', 'string', 'max:100'],
            'shipping_state' => ['required', 'string', 'max:100'],
            'shipping_postal_code' => ['required', 'string', 'max:20'],
            'shipping_country' => ['required', 'string', 'size:2', 'regex:/^[A-Z]{2}$/'],
            'customer_note' => ['nullable', 'string', 'max:500'],
            'payment_method' => ['required', 'string', Rule::in(array_map(
                static fn (PaymentMethod $method): string => $method->value,
                PaymentMethod::cases(),
            ))],
        ];
    }
}
