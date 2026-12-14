<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('role')->default('owner')->after('is_super_admin');
        });

        Schema::table('products', function (Blueprint $table) {
            $table->integer('cost_price')->default(0)->after('price');
        });

        Schema::table('sale_sessions', function (Blueprint $table) {
            $table->integer('expected_cash')->nullable()->after('end_cash');
            $table->integer('cash_difference')->nullable()->after('expected_cash');
            $table->text('closing_notes')->nullable()->after('cash_difference');
        });

        Schema::create('sale_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('session_id')->constrained('sale_sessions')->restrictOnDelete();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->string('receipt_number');
            $table->integer('subtotal');
            $table->integer('discount_total')->default(0);
            $table->integer('total');
            $table->string('status')->default('completed'); // completed, cancelled
            $table->dateTime('cancelled_at')->nullable();
            $table->foreignId('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('cancellation_reason')->nullable();
            $table->dateTime('sale_date')->useCurrent();
            $table->timestamps();

            $table->unique(['tenant_id', 'receipt_number'], 'sale_orders_tenant_receipt_unique');
            $table->index(['tenant_id', 'sale_date', 'status'], 'sale_orders_tenant_date_status_idx');
        });

        Schema::create('sale_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('sale_order_id')->constrained('sale_orders')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->integer('quantity');
            $table->integer('unit_price');
            $table->integer('unit_cost')->default(0);
            $table->integer('discount')->default(0);
            $table->integer('total');
            $table->timestamps();

            $table->index(['tenant_id', 'product_id'], 'sale_items_tenant_product_idx');
        });

        Schema::create('sale_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('sale_order_id')->constrained('sale_orders')->cascadeOnDelete();
            $table->string('payment_method'); // cash, card, transfer
            $table->integer('amount');
            $table->timestamps();
        });

        Schema::create('cash_movements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('session_id')->constrained('sale_sessions')->restrictOnDelete();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->string('type'); // in, out
            $table->integer('amount');
            $table->string('reason');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cash_movements');
        Schema::dropIfExists('sale_payments');
        Schema::dropIfExists('sale_items');
        Schema::dropIfExists('sale_orders');

        Schema::table('sale_sessions', function (Blueprint $table) {
            $table->dropColumn(['expected_cash', 'cash_difference', 'closing_notes']);
        });

        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn('cost_price');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('role');
        });
    }
};
