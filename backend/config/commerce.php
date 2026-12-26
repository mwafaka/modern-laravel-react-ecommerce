<?php

declare(strict_types=1);

return [

    /*
    |--------------------------------------------------------------------------
    | Commerce settings
    |--------------------------------------------------------------------------
    |
    | Business-configurable values shared by catalog, cart, checkout, order,
    | and dashboard code. Money values are integer cents in the store currency.
    |
    */

    'currency' => 'USD',

    // Flat shipping fee applied below the free-shipping threshold.
    'shipping_flat_cents' => 800,

    // Available subtotal at or above which shipping is free.
    'free_shipping_threshold_cents' => 10000,

    // Active products at or below this stock level count as low stock.
    'low_stock_threshold' => 5,

    // Maximum images allowed per product.
    'max_product_images' => 5,

];
