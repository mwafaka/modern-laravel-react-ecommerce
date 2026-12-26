<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->string('order_number', 40)->unique();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->string('status', 20);
            $table->string('payment_status', 20);
            $table->string('payment_method', 20);
            $table->string('shipping_name', 120);
            $table->string('shipping_phone', 30);
            $table->string('shipping_address_line1', 180);
            $table->string('shipping_address_line2', 180)->nullable();
            $table->string('shipping_city', 100);
            $table->string('shipping_state', 100);
            $table->string('shipping_postal_code', 20);
            $table->char('shipping_country', 2);
            $table->string('customer_note', 500)->nullable();
            $table->unsignedBigInteger('subtotal_cents');
            $table->unsignedBigInteger('shipping_total_cents');
            $table->unsignedBigInteger('total_cents');
            $table->timestamp('placed_at');
            $table->timestamps();

            $table->index(['user_id', 'placed_at']);
            $table->index(['status', 'placed_at']);
            $table->index('payment_status');
            $table->index('placed_at');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('orders');
    }
};
