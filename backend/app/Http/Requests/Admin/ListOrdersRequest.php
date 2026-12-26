<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin;

use App\Enums\OrderStatus;
use App\Enums\PaymentStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class ListOrdersRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $rules = [
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'status' => ['sometimes', 'string', Rule::in(array_map(
                static fn (OrderStatus $status): string => $status->value,
                OrderStatus::cases(),
            ))],
            'payment_status' => ['sometimes', 'string', Rule::in(array_map(
                static fn (PaymentStatus $status): string => $status->value,
                PaymentStatus::cases(),
            ))],
            'from' => ['sometimes', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'date_format:Y-m-d'],
            'sort' => ['sometimes', 'string', Rule::in(['newest', 'oldest', 'total_desc', 'total_asc'])],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];

        $from = $this->input('from');

        if (is_string($from) && $from !== '') {
            $rules['to'][] = 'after_or_equal:from';
        }

        return $rules;
    }
}
