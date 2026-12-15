<?php

use App\Models\Product;
use App\Models\ProductHistory;
use App\Models\ProductSale;
use App\Models\ProductSaleRule;
use App\Models\SaleItem;
use App\Models\SaleOrder;
use App\Models\SaleSession;
use App\Models\Tenant;
use App\Models\User;

use function Pest\Laravel\actingAs;

test('checkout calculates prices and active offers on server ignoring client totals', function () {
    $tenant = Tenant::factory()->create(['slug' => 'almacen-1']);
    $user = User::factory()->create(['tenant_id' => $tenant->id]);

    app()->instance('tenant', $tenant);

    $product = Product::create([
        'name' => 'Arroz 1kg',
        'price' => 2000,
        'stock' => 10,
        'critical_stock' => 2,
        'is_active' => true,
    ]);

    $offer = ProductSale::create([
        'name' => '10% Promo Arroz',
        'start_date' => now()->subDay(),
        'end_date' => now()->addDay(),
        'priority' => 10,
        'is_active' => true,
    ]);

    ProductSaleRule::create([
        'product_on_sale_id' => $offer->id,
        'product_id' => $product->id,
        'offer_type' => 'percentage',
        'minimal_quantity' => 2,
        'discount_value' => 10,
    ]);

    $session = SaleSession::create([
        'user_id' => $user->id,
        'start_cash' => 50000,
        'start_date' => now(),
    ]);

    // Attacker sends price = 0 and total = 0
    actingAs($user)
        ->post("/{$tenant->slug}/pos/checkout", [
            'session_id' => $session->id,
            'payment_method' => 'cash',
            'total' => 0,
            'items' => [
                [
                    'product_id' => $product->id,
                    'quantity' => 2,
                    'price' => 0,
                    'total' => 0,
                ],
            ],
        ])
        ->assertRedirect();

    // 2 * 2000 = 4000, minus 10% = 3600
    $order = SaleOrder::first();
    $item = SaleItem::first();
    expect($order)->not->toBeNull()
        ->and($order->subtotal)->toBe(4000)
        ->and($order->discount_total)->toBe(400)
        ->and($order->total)->toBe(3600)
        ->and($item->unit_price)->toBe(2000)
        ->and($item->total)->toBe(3600);

    expect($session->fresh()->total_cash_sales)->toBe(3600)
        ->and($session->fresh()->total_sales)->toBe(3600);

    expect($product->fresh()->stock)->toEqual(8);

    $history = ProductHistory::where('product_id', $product->id)->first();
    expect($history->previous_stock)->toEqual(10)
        ->and($history->quantity_change)->toEqual(-2)
        ->and($history->stock)->toEqual(8);
});

test('checkout prevents overselling when stock is insufficient', function () {
    $tenant = Tenant::factory()->create(['slug' => 'almacen-1']);
    $user = User::factory()->create(['tenant_id' => $tenant->id]);

    app()->instance('tenant', $tenant);

    $product = Product::create([
        'name' => 'Aceite 1L',
        'price' => 3000,
        'stock' => 2,
        'critical_stock' => 1,
        'is_active' => true,
    ]);

    $session = SaleSession::create([
        'user_id' => $user->id,
        'start_cash' => 10000,
        'start_date' => now(),
    ]);

    actingAs($user)
        ->post("/{$tenant->slug}/pos/checkout", [
            'session_id' => $session->id,
            'payment_method' => 'card',
            'items' => [
                ['product_id' => $product->id, 'quantity' => 5],
            ],
        ])
        ->assertSessionHasErrors('items');

    expect($product->fresh()->stock)->toEqual(2)
        ->and(SaleOrder::count())->toBe(0);
});

test('user cannot close another users cash session', function () {
    $tenant = Tenant::factory()->create(['slug' => 'almacen-1']);
    $cashier1 = User::factory()->create(['tenant_id' => $tenant->id]);
    $cashier2 = User::factory()->create(['tenant_id' => $tenant->id]);

    app()->instance('tenant', $tenant);

    $session1 = SaleSession::create([
        'user_id' => $cashier1->id,
        'start_cash' => 20000,
        'start_date' => now(),
    ]);

    actingAs($cashier2)
        ->post("/{$tenant->slug}/pos/end-session", [
            'session_id' => $session1->id,
            'end_cash' => 20000,
        ])
        ->assertSessionHasErrors('session_id');

    expect($session1->fresh()->end_date)->toBeNull();
});
