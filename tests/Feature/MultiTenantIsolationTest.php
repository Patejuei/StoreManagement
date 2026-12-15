<?php

use App\Models\Product;
use App\Models\SaleSession;
use App\Models\Tenant;
use App\Models\User;

use function Pest\Laravel\actingAs;

test('regular user without tenant_id is blocked from accessing any tenant', function () {
    $tenant = Tenant::factory()->create(['slug' => 'tienda-a']);
    $user = User::factory()->create([
        'tenant_id' => null,
        'is_super_admin' => false,
    ]);

    actingAs($user)
        ->get("/{$tenant->slug}/dashboard")
        ->assertForbidden();
});

test('user from tenant A cannot mutate tenant B resources', function () {
    $tenantA = Tenant::factory()->create(['slug' => 'tienda-a']);
    $tenantB = Tenant::factory()->create(['slug' => 'tienda-b']);

    $userA = User::factory()->create([
        'tenant_id' => $tenantA->id,
        'is_super_admin' => false,
    ]);

    actingAs($userA)
        ->post("/{$tenantB->slug}/inventory", [
            'name' => 'Producto Intruso',
            'price' => 1000,
            'stock' => 10,
            'critical_stock' => 2,
        ])
        ->assertForbidden();
});

test('two tenants can have products with the same SKU', function () {
    $tenantA = Tenant::factory()->create(['slug' => 'tienda-a']);
    $tenantB = Tenant::factory()->create(['slug' => 'tienda-b']);

    $userA = User::factory()->create(['tenant_id' => $tenantA->id]);
    $userB = User::factory()->create(['tenant_id' => $tenantB->id]);

    actingAs($userA)
        ->post("/{$tenantA->slug}/inventory", [
            'name' => 'Bebida A',
            'price' => 1500,
            'stock' => 20,
            'critical_stock' => 5,
            'sku' => '7801234567890',
        ])
        ->assertRedirect();

    actingAs($userB)
        ->post("/{$tenantB->slug}/inventory", [
            'name' => 'Bebida B',
            'price' => 1600,
            'stock' => 15,
            'critical_stock' => 3,
            'sku' => '7801234567890',
        ])
        ->assertRedirect();

    expect(Product::withoutGlobalScopes()->where('sku', '7801234567890')->count())->toBe(2);
});

test('checkout rejects product belonging to another tenant', function () {
    $tenantA = Tenant::factory()->create(['slug' => 'tienda-a']);
    $tenantB = Tenant::factory()->create(['slug' => 'tienda-b']);

    $userA = User::factory()->create(['tenant_id' => $tenantA->id]);

    app()->instance('tenant', $tenantB);
    $productB = Product::create([
        'name' => 'Producto B',
        'price' => 2000,
        'stock' => 10,
        'critical_stock' => 1,
        'is_active' => true,
    ]);

    app()->instance('tenant', $tenantA);
    $sessionA = SaleSession::create([
        'user_id' => $userA->id,
        'start_cash' => 10000,
        'start_date' => now(),
    ]);

    actingAs($userA)
        ->post("/{$tenantA->slug}/pos/checkout", [
            'session_id' => $sessionA->id,
            'payment_method' => 'cash',
            'items' => [
                ['product_id' => $productB->id, 'quantity' => 1],
            ],
        ])
        ->assertSessionHasErrors(['items.0.product_id']);
});
