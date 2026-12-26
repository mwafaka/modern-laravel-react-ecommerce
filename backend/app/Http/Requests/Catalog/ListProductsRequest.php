<?php

declare(strict_types=1);

namespace App\Http\Requests\Catalog;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class ListProductsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Accept the documented boolean query values (1, 0, true, false) by
     * normalizing the words to their numeric equivalents before validation.
     */
    protected function prepareForValidation(): void
    {
        $featured = $this->input('featured');

        if (is_string($featured)) {
            $normalized = strtolower($featured);

            if ($normalized === 'true' || $normalized === 'false') {
                $this->merge(['featured' => $normalized === 'true' ? '1' : '0']);
            }
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'category' => ['sometimes', 'nullable', 'string', 'max:100'],
            'min_price_cents' => ['sometimes', 'integer', 'min:0'],
            'max_price_cents' => ['sometimes', 'integer', 'min:0'],
            'featured' => ['sometimes', 'boolean'],
            'sort' => ['sometimes', 'string', Rule::in(['newest', 'price_asc', 'price_desc', 'name_asc', 'name_desc'])],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:48'],
        ];
    }
}
