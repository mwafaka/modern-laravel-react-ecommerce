<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class ListProductsRequest extends FormRequest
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
        return [
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'category_id' => ['sometimes', 'integer', 'exists:categories,id'],
            'status' => ['sometimes', 'string', Rule::in(['active', 'inactive', 'all'])],
            'stock' => ['sometimes', 'string', Rule::in(['low', 'out'])],
            'sort' => ['sometimes', 'string', Rule::in([
                'newest',
                'price_asc',
                'price_desc',
                'name_asc',
                'name_desc',
                'stock_asc',
                'stock_desc',
            ])],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }
}
