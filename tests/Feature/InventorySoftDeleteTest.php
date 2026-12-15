<?php

use App\Models\Product;
use App\Models\SaleItem;
use App\Models\SaleOrder;
use App\Models\SaleSession;
use App\Models\Tenant;
use App\Models\User;

use function Pest\Laravel\actingAs;

test('deleting a product soft-deletes it and preserves historical sales', function () {
    $tenant = Tenant::factory()->create(['slug' => 'almacen-soft']);
    $user = User::factory()->create(['tenant_id' => $tenant->id]);

    app()->instance('tenant', $tenant);

    $product = Product::create([
        'name' => 'Leche Entera 1L',
        'price' => 1200,
        'stock' => 10,
        'critical_stock' => 2,
        'is_active' => true,
    ]);

    $session = SaleSession::create([
        'user_id' => $user->id,
        'start_cash' => 10000,
        'start_date' => now(),
    ]);

    $order = SaleOrder::create([
        'session_id' => $session->id,
        'user_id' => $user->id,
        'receipt_number' => 'BOL-000001',
        'subtotal' => 2400,
        'discount_total' => 0,
        'total' => 2400,
        'status' => 'completed',
        'sale_date' => now(),
    ]);

    $saleItem = SaleItem::create([
        'sale_order_id' => $order->id,
        'product_id' => $product->id,
        'quantity' => 2,
        'unit_price' => 1200,
        'unit_cost' => 800,
        'discount' => 0,
        'total' => 2400,
    ]);

    actingAs($user)
        ->delete("/{$tenant->slug}/inventory/{$product->id}")
        ->assertRedirect();

    expect(Product::find($product->id))->toBeNull()
        ->and(Product::withTrashed()->find($product->id))->not->toBeNull()
        ->and(SaleOrder::find($order->id))->not->toBeNull()
        ->and(SaleItem::find($saleItem->id))->not->toBeNull();
});
