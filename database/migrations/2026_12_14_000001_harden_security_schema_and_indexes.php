<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tenants', function (Blueprint $table) {
            $table->unsignedBigInteger('last_receipt_number')->default(0)->after('slug');
        });

        // Backfill per-tenant sequential counter from existing sale_orders
        $counts = DB::table('sale_orders')
            ->select('tenant_id', DB::raw('COUNT(*) as total'))
            ->groupBy('tenant_id')
            ->get();

        foreach ($counts as $row) {
            DB::table('tenants')
                ->where('id', $row->tenant_id)
                ->update(['last_receipt_number' => (int) $row->total]);
        }

        Schema::table('tuu_integrations', function (Blueprint $table) {
            $table->text('api_key')->change();
        });

        Schema::dropIfExists('sales');

        Schema::table('sale_orders', function (Blueprint $table) {
            $table->index(['tenant_id', 'status', 'sale_date'], 'sale_orders_tenant_status_date_idx');
        });

        Schema::table('sale_items', function (Blueprint $table) {
            $table->index(['tenant_id', 'sale_order_id'], 'sale_items_tenant_order_idx');
        });

        Schema::table('sale_payments', function (Blueprint $table) {
            $table->index(['tenant_id', 'sale_order_id'], 'sale_payments_tenant_order_idx');
        });

        Schema::table('cash_movements', function (Blueprint $table) {
            $table->index(['tenant_id', 'session_id', 'type'], 'cash_movements_tenant_session_type_idx');
        });

        Schema::table('customer_payments', function (Blueprint $table) {
            $table->index(['tenant_id', 'customer_id', 'id'], 'customer_payments_tenant_cust_id_idx');
        });

        Schema::table('product_history', function (Blueprint $table) {
            $table->index(['tenant_id', 'product_id', 'created_at'], 'product_history_tenant_prod_created_idx');
        });

        Schema::table('product_on_sale', function (Blueprint $table) {
            $table->index(['tenant_id', 'is_active', 'start_date', 'end_date'], 'product_on_sale_tenant_active_dates_idx');
        });
    }

    public function down(): void
    {
        Schema::table('product_on_sale', function (Blueprint $table) {
            $table->dropIndex('product_on_sale_tenant_active_dates_idx');
        });

        Schema::table('product_history', function (Blueprint $table) {
            $table->dropIndex('product_history_tenant_prod_created_idx');
        });

        Schema::table('customer_payments', function (Blueprint $table) {
            $table->dropIndex('customer_payments_tenant_cust_id_idx');
        });

        Schema::table('cash_movements', function (Blueprint $table) {
            $table->dropIndex('cash_movements_tenant_session_type_idx');
        });

        Schema::table('sale_payments', function (Blueprint $table) {
            $table->dropIndex('sale_payments_tenant_order_idx');
        });

        Schema::table('sale_items', function (Blueprint $table) {
            $table->dropIndex('sale_items_tenant_order_idx');
        });

        Schema::table('sale_orders', function (Blueprint $table) {
            $table->dropIndex('sale_orders_tenant_status_date_idx');
        });

        Schema::create('sales', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained('products')->onDelete('cascade');
            $table->foreignId('session_id')->constrained('sale_sessions')->onDelete('cascade');
            $table->integer('quantity');
            $table->integer('price');
            $table->string('payment_method');
            $table->integer('total');
            $table->dateTime('sale_date')->useCurrent();
            $table->foreignId('tenant_id')->nullable()->constrained()->onDelete('cascade');
            $table->timestamps();
            $table->index(['tenant_id', 'sale_date'], 'sales_tenant_date_idx');
        });

        Schema::table('tuu_integrations', function (Blueprint $table) {
            $table->string('api_key')->change();
        });

        Schema::table('tenants', function (Blueprint $table) {
            $table->dropColumn('last_receipt_number');
        });
    }
};
