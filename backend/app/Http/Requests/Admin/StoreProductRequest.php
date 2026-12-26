<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin;

use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

final class StoreProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $data = [];

        if ($this->has('name') && is_string($this->input('name'))) {
            $data['name'] = trim($this->input('name'));
        }

        if ($this->has('sku') && is_string($this->input('sku'))) {
            $data['sku'] = Str::upper(trim($this->input('sku')));
        }

        if ($data !== []) {
            $this->merge($data);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'name' => ['required', 'string', 'max:160'],
            'sku' => ['required', 'string', 'max:64', 'regex:/^[A-Za-z0-9._-]+$/', Rule::unique('products', 'sku')],
            'description' => ['required', 'string', 'max:20000'],
            'price_cents' => ['required', 'integer', 'min:1', 'max:100000000'],
            'compare_at_price_cents' => ['nullable', 'integer', 'min:1', 'max:100000000'],
            'stock_quantity' => ['required', 'integer', 'min:0', 'max:1000000'],
            'is_active' => ['sometimes', 'boolean'],
            'is_featured' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * The compare-at price must be greater than or equal to the price.
     *
     * @return array<int, callable>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->hasAny(['price_cents', 'compare_at_price_cents'])) {
                    return;
                }

                $price = $this->input('price_cents');
                $compareAt = $this->input('compare_at_price_cents');

                if ($compareAt !== null && is_numeric($price) && is_numeric($compareAt) && (int) $compareAt < (int) $price) {
                    $validator->errors()->add(
                        'compare_at_price_cents',
                        'The compare-at price must be greater than or equal to the price.',
                    );
                }
            },
        ];
    }
}
