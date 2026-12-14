<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->string('unit_type')->default('unit')->after('sku'); // unit, kg, lt
            $table->decimal('stock', 10, 3)->default(0)->change();
            $table->decimal('critical_stock', 10, 3)->default(1)->change();
        });

        Schema::table('sale_items', function (Blueprint $table) {
            $table->decimal('quantity', 10, 3)->change();
        });

        Schema::table('purchase_items', function (Blueprint $table) {
            $table->decimal('quantity', 10, 3)->change();
        });

        Schema::table('product_history', function (Blueprint $table) {
            $table->decimal('previous_stock', 10, 3)->default(0)->change();
            $table->decimal('quantity_change', 10, 3)->default(0)->change();
            $table->decimal('stock', 10, 3)->default(0)->change();
        });

        Schema::create('customers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->string('name');
            $table->string('rut')->nullable();
            $table->string('phone')->nullable();
            $table->string('email')->nullable();
            $table->integer('credit_limit')->default(0);
            $table->integer('balance')->default(0);
            $table->boolean('is_active')->default(true);
            $table->softDeletes();
            $table->timestamps();

            $table->index(['tenant_id', 'is_active', 'name'], 'customers_tenant_active_name_idx');
        });

        Schema::create('customer_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('customer_id')->constrained('customers')->restrictOnDelete();
            $table->foreignId('session_id')->nullable()->constrained('sale_sessions')->nullOnDelete();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->integer('amount');
            $table->string('payment_method')->default('cash'); // cash, card, transfer
            $table->string('notes')->nullable();
            $table->timestamps();
        });

        Schema::table('sale_orders', function (Blueprint $table) {
            $table->foreignId('customer_id')->nullable()->after('user_id')->constrained('customers')->nullOnDelete();
        });

        Schema::create('product_batches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->string('lot_number')->nullable();
            $table->date('expiration_date');
            $table->decimal('quantity', 10, 3)->default(0);
            $table->timestamps();

            $table->index(['tenant_id', 'expiration_date'], 'product_batches_tenant_exp_idx');
        });

        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->restrictOnDelete();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->string('category'); // arriendo, servicios, sueldos, insumos, otros
            $table->string('description');
            $table->integer('amount');
            $table->date('expense_date');
            $table->timestamps();

            $table->index(['tenant_id', 'expense_date'], 'expenses_tenant_date_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('expenses');
        Schema::dropIfExists('product_batches');

        Schema::table('sale_orders', function (Blueprint $table) {
            $table->dropForeign(['customer_id']);
            $table->dropColumn('customer_id');
        });

        Schema::dropIfExists('customer_payments');
        Schema::dropIfExists('customers');

        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn('unit_type');
        });
    }
};
