<?php

use App\Enums\UserRole;
use App\Models\Product;
use App\Models\SaleOrder;
use App\Models\SalePayment;
use App\Models\SaleSession;
use App\Models\Tenant;
use App\Models\User;
use function Pest\Laravel\actingAs;

test('checkout supports mixed payments and snapshots product cost', function () {
    $tenant = Tenant::factory()->create(['slug' => 'almacen-mix']);
    $user = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Cashier]);

    app()->instance('tenant', $tenant);

    $product = Product::create([
        'name' => 'Queso Gauda',
        'price' => 5000,
        'cost_price' => 3200,
        'stock' => 10,
        'critical_stock' => 2,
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
            'items' => [
                ['product_id' => $product->id, 'quantity' => 2],
            ],
            'payments' => [
                ['payment_method' => 'cash', 'amount' => 4000],
                ['payment_method' => 'card', 'amount' => 6000],
            ],
        ])
        ->assertRedirect();

    $order = SaleOrder::with(['items', 'payments'])->first();
    expect($order)->not->toBeNull()
        ->and($order->total)->toBe(10000)
        ->and($order->items->first()->unit_cost)->toBe(3200)
        ->and($order->payments->count())->toBe(2);

    expect($session->fresh()->total_cash_sales)->toBe(4000)
        ->and($session->fresh()->total_card_sales)->toBe(6000)
        ->and($session->fresh()->total_sales)->toBe(10000);
});

test('cashier cannot cancel an order while owner can cancel and revert stock and session', function () {
    $tenant = Tenant::factory()->create(['slug' => 'almacen-cancel']);
    $cashier = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Cashier]);
    $owner = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Owner]);

    app()->instance('tenant', $tenant);

    $product = Product::create([
        'name' => 'Jugo 1L',
        'price' => 1500,
        'cost_price' => 900,
        'stock' => 10,
        'critical_stock' => 2,
        'is_active' => true,
    ]);

    $session = SaleSession::create([
        'user_id' => $cashier->id,
        'start_cash' => 10000,
        'start_date' => now(),
    ]);

    actingAs($cashier)->post("/{$tenant->slug}/pos/checkout", [
        'session_id' => $session->id,
        'payment_method' => 'cash',
        'items' => [['product_id' => $product->id, 'quantity' => 2]],
    ]);

    $order = SaleOrder::first();
    expect($product->fresh()->stock)->toEqual(8)
        ->and($session->fresh()->total_sales)->toBe(3000);

    // Cashier forbidden
    actingAs($cashier)
        ->post("/{$tenant->slug}/pos/orders/{$order->id}/cancel", ['reason' => 'Error de cobro'])
        ->assertForbidden();

    // Owner allowed
    actingAs($owner)
        ->post("/{$tenant->slug}/pos/orders/{$order->id}/cancel", ['reason' => 'Error de cobro'])
        ->assertRedirect();

    expect($order->fresh()->status)->toBe('cancelled')
        ->and($product->fresh()->stock)->toEqual(10)
        ->and($session->fresh()->total_cash_sales)->toBe(0)
        ->and($session->fresh()->total_sales)->toBe(0);
});

test('cash movements affect expected cash and difference on session close', function () {
    $tenant = Tenant::factory()->create(['slug' => 'almacen-arqueo']);
    $cashier = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Cashier]);

    app()->instance('tenant', $tenant);

    $session = SaleSession::create([
        'user_id' => $cashier->id,
        'start_cash' => 20000,
        'start_date' => now(),
    ]);

    actingAs($cashier)->post("/{$tenant->slug}/pos/cash-movement", [
        'session_id' => $session->id,
        'type' => 'in',
        'amount' => 5000,
        'reason' => 'Sencillo adicional',
    ])->assertRedirect();

    actingAs($cashier)->post("/{$tenant->slug}/pos/cash-movement", [
        'session_id' => $session->id,
        'type' => 'out',
        'amount' => 3000,
        'reason' => 'Pago panadero',
    ])->assertRedirect();

    // Expected: 20000 + 5000 - 3000 = 22000. End cash = 21500 => difference = -500
    actingAs($cashier)->post("/{$tenant->slug}/pos/end-session", [
        'session_id' => $session->id,
        'end_cash' => 21500,
        'closing_notes' => 'Faltó una moneda de 500',
    ])->assertRedirect();

    $closed = $session->fresh();
    expect($closed->expected_cash)->toBe(22000)
        ->and($closed->cash_difference)->toBe(-500)
        ->and($closed->closing_notes)->toBe('Faltó una moneda de 500');
});

test('purchase updates weighted average cost_price on product', function () {
    $tenant = Tenant::factory()->create(['slug' => 'almacen-cost']);
    $warehouse = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Warehouse]);

    app()->instance('tenant', $tenant);

    $product = Product::create([
        'name' => 'Azúcar 1kg',
        'price' => 1600,
        'cost_price' => 1000,
        'stock' => 10,
        'critical_stock' => 2,
        'is_active' => true,
    ]);

    actingAs($warehouse)
        ->post("/{$tenant->slug}/purchases", [
            'type' => 'external',
            'items' => [
                ['product_id' => $product->id, 'quantity' => 10, 'unit_cost' => 1200],
            ],
        ])
        ->assertRedirect();

    // Weighted average: (10*1000 + 10*1200) / 20 = 1100
    expect($product->fresh()->stock)->toEqual(20)
        ->and($product->fresh()->cost_price)->toBe(1100);
});

test('cashier role cannot access reports or delete inventory', function () {
    $tenant = Tenant::factory()->create(['slug' => 'almacen-roles']);
    $cashier = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Cashier]);

    app()->instance('tenant', $tenant);

    $product = Product::create([
        'name' => 'Producto Test',
        'price' => 1000,
        'stock' => 5,
        'critical_stock' => 1,
        'is_active' => true,
    ]);

    actingAs($cashier)->get("/{$tenant->slug}/reports")->assertForbidden();
    actingAs($cashier)->delete("/{$tenant->slug}/inventory/{$product->id}")->assertForbidden();
});
