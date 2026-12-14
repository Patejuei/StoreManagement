<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['tenants', 'users', 'products', 'suppliers'] as $tableName) {
            Schema::table($tableName, function (Blueprint $table) {
                $table->softDeletes();
            });
        }

        Schema::table('product_history', function (Blueprint $table) {
            $table->integer('previous_stock')->default(0)->after('product_id');
            $table->integer('quantity_change')->default(0)->after('previous_stock');
            $table->index(['tenant_id', 'created_at'], 'product_history_tenant_created_idx');
        });

        Schema::table('products', function (Blueprint $table) {
            $table->unique(['tenant_id', 'sku'], 'products_tenant_sku_unique');
            $table->index(['tenant_id', 'is_active', 'stock'], 'products_tenant_active_stock_idx');
        });

        Schema::table('sales', function (Blueprint $table) {
            $table->index(['tenant_id', 'sale_date'], 'sales_tenant_date_idx');
        });

        Schema::table('purchases', function (Blueprint $table) {
            $table->index(['tenant_id', 'purchase_date'], 'purchases_tenant_date_idx');
        });

        Schema::table('sale_sessions', function (Blueprint $table) {
            $table->index(['tenant_id', 'user_id', 'end_date'], 'sale_sessions_tenant_user_end_idx');
        });
    }

    public function down(): void
    {
        Schema::table('sale_sessions', function (Blueprint $table) {
            $table->dropIndex('sale_sessions_tenant_user_end_idx');
        });

        Schema::table('purchases', function (Blueprint $table) {
            $table->dropIndex('purchases_tenant_date_idx');
        });

        Schema::table('sales', function (Blueprint $table) {
            $table->dropIndex('sales_tenant_date_idx');
        });

        Schema::table('products', function (Blueprint $table) {
            $table->dropUnique('products_tenant_sku_unique');
            $table->dropIndex('products_tenant_active_stock_idx');
        });

        Schema::table('product_history', function (Blueprint $table) {
            $table->dropIndex('product_history_tenant_created_idx');
            $table->dropColumn(['previous_stock', 'quantity_change']);
        });

        foreach (['tenants', 'users', 'products', 'suppliers'] as $tableName) {
            Schema::table($tableName, function (Blueprint $table) {
                $table->dropSoftDeletes();
            });
        }
    }
};
