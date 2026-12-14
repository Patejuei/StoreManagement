<?php

use App\Models\Product;
use App\Models\Sale;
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

    $sale = Sale::create([
        'product_id' => $product->id,
        'session_id' => $session->id,
        'quantity' => 2,
        'price' => 1200,
        'payment_method' => 'cash',
        'total' => 2400,
        'sale_date' => now(),
    ]);

    actingAs($user)
        ->delete("/{$tenant->slug}/inventory/{$product->id}")
        ->assertRedirect();

    expect(Product::find($product->id))->toBeNull()
        ->and(Product::withTrashed()->find($product->id))->not->toBeNull()
        ->and(Sale::find($sale->id))->not->toBeNull();
});
