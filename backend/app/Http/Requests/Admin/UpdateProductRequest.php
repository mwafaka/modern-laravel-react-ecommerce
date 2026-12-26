<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin;

use App\Models\Product;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

final class UpdateProductRequest extends FormRequest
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
        $product = $this->route('product');
        $productId = $product instanceof Product ? $product->id : null;

        return [
            'category_id' => ['sometimes', 'required', 'integer', 'exists:categories,id'],
            'name' => ['sometimes', 'required', 'string', 'max:160'],
            'sku' => [
                'sometimes',
                'required',
                'string',
                'max:64',
                'regex:/^[A-Za-z0-9._-]+$/',
                Rule::unique('products', 'sku')->ignore($productId),
            ],
            'description' => ['sometimes', 'required', 'string', 'max:20000'],
            'price_cents' => ['sometimes', 'required', 'integer', 'min:1', 'max:100000000'],
            'compare_at_price_cents' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:100000000'],
            'stock_quantity' => ['sometimes', 'required', 'integer', 'min:0', 'max:1000000'],
            'is_active' => ['sometimes', 'boolean'],
            'is_featured' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * The effective compare-at price (new or existing) must be greater than or
     * equal to the effective price (new or existing).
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

                $product = $this->route('product');

                if (! $product instanceof Product) {
                    return;
                }

                $input = $this->all();
                $price = array_key_exists('price_cents', $input) ? $input['price_cents'] : $product->price_cents;
                $compareAt = array_key_exists('compare_at_price_cents', $input)
                    ? $input['compare_at_price_cents']
                    : $product->compare_at_price_cents;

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
