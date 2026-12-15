<?php

use App\Enums\UserRole;
use App\Models\CashMovement;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\SaleOrder;
use App\Models\SaleSession;
use App\Models\Tenant;
use App\Models\User;

use function Pest\Laravel\actingAs;

test('bulk product supports decimal quantities and rounds line total', function () {
    $tenant = Tenant::factory()->create(['slug' => 'almacen-granel']);
    $cashier = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Cashier]);

    app()->instance('tenant', $tenant);

    $cheese = Product::create([
        'name' => 'Queso Laminado',
        'price' => 9000,
        'cost_price' => 6000,
        'stock' => 5.0,
        'critical_stock' => 1.0,
        'unit_type' => 'kg',
        'is_active' => true,
    ]);

    $session = SaleSession::create([
        'user_id' => $cashier->id,
        'start_cash' => 10000,
        'start_date' => now(),
    ]);

    actingAs($cashier)
        ->post("/{$tenant->slug}/pos/checkout", [
            'session_id' => $session->id,
            'payment_method' => 'cash',
            'items' => [
                ['product_id' => $cheese->id, 'quantity' => 0.25],
            ],
        ])
        ->assertRedirect();

    $order = SaleOrder::with('items')->first();
    expect($order->total)->toBe(2250)
        ->and($order->items->first()->quantity)->toBe(0.25)
        ->and((float) $cheese->fresh()->stock)->toBe(4.75);
});

test('credit sale updates customer balance enforces limit and supports payments', function () {
    $tenant = Tenant::factory()->create(['slug' => 'almacen-fiado']);
    $cashier = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Cashier]);

    app()->instance('tenant', $tenant);

    $product = Product::create([
        'name' => 'Bidón Agua 20L',
        'price' => 4000,
        'stock' => 10,
        'critical_stock' => 2,
        'is_active' => true,
    ]);

    $customer = Customer::create([
        'name' => 'Juan Pérez',
        'credit_limit' => 5000,
        'balance' => 0,
        'is_active' => true,
    ]);

    $session = SaleSession::create([
        'user_id' => $cashier->id,
        'start_cash' => 10000,
        'start_date' => now(),
    ]);

    // 1 unit = 4000 <= 5000 limit
    actingAs($cashier)
        ->post("/{$tenant->slug}/pos/checkout", [
            'session_id' => $session->id,
            'customer_id' => $customer->id,
            'payment_method' => 'credit',
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ])
        ->assertRedirect();

    expect($customer->fresh()->balance)->toBe(4000);

    // Another 4000 exceeds 5000 limit
    actingAs($cashier)
        ->post("/{$tenant->slug}/pos/checkout", [
            'session_id' => $session->id,
            'customer_id' => $customer->id,
            'payment_method' => 'credit',
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
        ])
        ->assertSessionHasErrors('customer_id');

    // Customer pays 2500 in cash
    actingAs($cashier)
        ->post("/{$tenant->slug}/customers/{$customer->id}/payments", [
            'amount' => 2500,
            'payment_method' => 'cash',
            'notes' => 'Abono parcial',
        ])
        ->assertRedirect();

    expect($customer->fresh()->balance)->toBe(1500)
        ->and($session->fresh()->total_cash_sales)->toBe(0)
        ->and(CashMovement::where('session_id', $session->id)->where('type', 'in')->sum('amount'))->toBe(2500);
});

test('purchase creates expiration batch and expenses calculate net profit on dashboard', function () {
    $tenant = Tenant::factory()->create(['slug' => 'almacen-lotes']);
    $owner = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Owner]);

    app()->instance('tenant', $tenant);

    $yogurt = Product::create([
        'name' => 'Yogurt Natural',
        'price' => 1000,
        'cost_price' => 500,
        'stock' => 0,
        'critical_stock' => 2,
        'is_active' => true,
    ]);

    actingAs($owner)
        ->post("/{$tenant->slug}/purchases", [
            'type' => 'external',
            'items' => [
                [
                    'product_id' => $yogurt->id,
                    'quantity' => 10,
                    'unit_cost' => 500,
                    'lot_number' => 'LOT-2026-A',
                    'expiration_date' => now()->addDays(10)->toDateString(),
                ],
            ],
        ])
        ->assertRedirect();

    expect(ProductBatch::count())->toBe(1)
        ->and(ProductBatch::first()->lot_number)->toBe('LOT-2026-A');

    actingAs($owner)
        ->post("/{$tenant->slug}/expenses", [
            'category' => 'servicios',
            'description' => 'Cuenta de luz',
            'amount' => 15000,
            'expense_date' => now()->toDateString(),
        ])
        ->assertRedirect();

    expect(Expense::count())->toBe(1);

    actingAs($owner)
        ->get("/{$tenant->slug}/dashboard")
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('totalExpenses', 15000)
            ->where('netProfit', -15000)
            ->has('expiringBatches', 1)
        );
});
