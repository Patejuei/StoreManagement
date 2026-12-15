<?php

use App\Enums\UserRole;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\SaleOrder;
use App\Models\SaleSession;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

use function Pest\Laravel\actingAs;

test('cross-tenant IDOR is blocked on all route-model-bound endpoints', function () {
    Storage::fake('public');

    $tenantA = Tenant::factory()->create(['slug' => 'tienda-a']);
    $tenantB = Tenant::factory()->create(['slug' => 'tienda-b']);

    $ownerA = User::factory()->create(['tenant_id' => $tenantA->id, 'role' => UserRole::Owner]);
    $ownerB = User::factory()->create(['tenant_id' => $tenantB->id, 'role' => UserRole::Owner]);

    app()->instance('tenant', $tenantB);
    $imagePath = UploadedFile::fake()->image('secret-b.jpg')->store('products', 'public');
    $productB = Product::create([
        'name' => 'Producto Secreto B',
        'price' => 5000,
        'cost_price' => 3000,
        'stock' => 10,
        'critical_stock' => 1,
        'image' => $imagePath,
        'is_active' => true,
    ]);
    $supplierB = Supplier::create(['name' => 'Proveedor B', 'is_active' => true]);
    $purchaseB = Purchase::create([
        'supplier_id' => $supplierB->id,
        'user_id' => $ownerB->id,
        'total' => 10000,
        'type' => 'external',
        'purchase_date' => now(),
    ]);
    $customerB = Customer::create([
        'name' => 'Cliente B',
        'credit_limit' => 20000,
        'balance' => 0,
        'is_active' => true,
    ]);
    $expenseB = Expense::create([
        'user_id' => $ownerB->id,
        'category' => 'arriendo',
        'description' => 'Arriendo B',
        'amount' => 100000,
        'expense_date' => now()->toDateString(),
    ]);

    app()->forgetInstance('tenant');

    // Update product B from tenant A with remove_image=1 must 404 and NOT delete Tenant B's image
    actingAs($ownerA)
        ->put("/{$tenantA->slug}/inventory/{$productB->id}", [
            'name' => 'Hacked',
            'price' => 100,
            'stock' => 1,
            'critical_stock' => 1,
            'remove_image' => true,
        ])
        ->assertNotFound();

    Storage::disk('public')->assertExists($imagePath);
    expect(Product::withoutGlobalScopes()->find($productB->id)->name)->toBe('Producto Secreto B');

    actingAs($ownerA)->delete("/{$tenantA->slug}/inventory/{$productB->id}")->assertNotFound();
    actingAs($ownerA)->get("/{$tenantA->slug}/inventory/{$productB->id}/history")->assertNotFound();
    actingAs($ownerA)->get("/{$tenantA->slug}/purchases/{$purchaseB->id}")->assertNotFound();
    actingAs($ownerA)->put("/{$tenantA->slug}/suppliers/{$supplierB->id}", ['name' => 'Hack'])->assertNotFound();
    actingAs($ownerA)->delete("/{$tenantA->slug}/suppliers/{$supplierB->id}")->assertNotFound();
    actingAs($ownerA)->put("/{$tenantA->slug}/customers/{$customerB->id}", ['name' => 'Hack', 'credit_limit' => 0])->assertNotFound();
    actingAs($ownerA)->delete("/{$tenantA->slug}/customers/{$customerB->id}")->assertNotFound();
    actingAs($ownerA)->delete("/{$tenantA->slug}/expenses/{$expenseB->id}")->assertNotFound();
});

test('user with null role fails closed on hasRole check', function () {
    $user = new User(['name' => 'No Role', 'email' => 'norole@example.com']);
    $user->is_super_admin = false;
    $user->role = null;

    expect($user->hasRole(UserRole::Owner))->toBeFalse()
        ->and($user->hasRole(UserRole::Cashier))->toBeFalse();
});

test('strict least-privilege RBAC blocks warehouse and restricts cashier', function () {
    $tenant = Tenant::factory()->create(['slug' => 'tienda-rbac']);
    $warehouse = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Warehouse]);
    $cashier = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Cashier]);

    app()->instance('tenant', $tenant);
    $product = Product::create([
        'name' => 'Café',
        'price' => 3500,
        'cost_price' => 2100,
        'stock' => 20,
        'critical_stock' => 2,
        'is_active' => true,
    ]);
    $customer = Customer::create([
        'name' => 'Cliente Fiado',
        'credit_limit' => 10000,
        'balance' => 0,
        'is_active' => true,
    ]);
    app()->forgetInstance('tenant');

    // Warehouse is blocked from POS and Customers
    actingAs($warehouse)->get("/{$tenant->slug}/pos")->assertForbidden();
    actingAs($warehouse)->post("/{$tenant->slug}/pos/start-session", ['start_cash' => 10000])->assertForbidden();
    actingAs($warehouse)->get("/{$tenant->slug}/customers")->assertForbidden();
    actingAs($warehouse)->post("/{$tenant->slug}/customers", ['name' => 'Test'])->assertForbidden();

    // Warehouse cannot see cost_price or financial profits, and preserves cost_price on update
    actingAs($warehouse)
        ->get("/{$tenant->slug}/inventory")
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('canViewCosts', false)
            ->missing('products.data.0.cost_price')
        );

    actingAs($warehouse)
        ->put("/{$tenant->slug}/inventory/{$product->id}", [
            'name' => 'Café Molido',
            'price' => 3600,
            'cost_price' => 999999,
            'stock' => 20,
            'critical_stock' => 2,
        ])
        ->assertRedirect();
    expect($product->fresh()->cost_price)->toBe(2100);

    actingAs($warehouse)
        ->get("/{$tenant->slug}/dashboard")
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('canViewFinancials', false)->where('grossProfit', 0));

    // Cashier is blocked from quick-product, inventory mutations, purchases, suppliers, reports, offers, expenses
    actingAs($cashier)->post("/{$tenant->slug}/pos/quick-product", [
        'name' => 'Intento',
        'price' => 1000,
        'stock' => 5,
        'sku' => 'CASHIER-SKU',
    ])->assertForbidden();
    actingAs($cashier)->post("/{$tenant->slug}/inventory", [
        'name' => 'Intento',
        'price' => 1000,
        'stock' => 5,
        'critical_stock' => 1,
    ])->assertForbidden();
    actingAs($cashier)->get("/{$tenant->slug}/purchases")->assertForbidden();
    actingAs($cashier)->get("/{$tenant->slug}/suppliers")->assertForbidden();
    actingAs($cashier)->get("/{$tenant->slug}/offers")->assertForbidden();
    actingAs($cashier)->get("/{$tenant->slug}/expenses")->assertForbidden();
    actingAs($cashier)->delete("/{$tenant->slug}/customers/{$customer->id}")->assertForbidden();

    // Cashier cannot modify customer's credit_limit
    actingAs($cashier)->put("/{$tenant->slug}/customers/{$customer->id}", [
        'name' => 'Cliente Fiado Editado',
        'credit_limit' => 999999,
    ])->assertRedirect();
    expect($customer->fresh()->credit_limit)->toBe(10000);
});

test('super admin attribution resolves inside tenant routes and self-demotion via update is blocked', function () {
    $tenant = Tenant::factory()->create(['slug' => 'tienda-sa']);
    $superAdmin = User::factory()->create([
        'tenant_id' => null,
        'is_super_admin' => true,
        'role' => UserRole::Owner,
    ]);
    $unassignedUser = User::factory()->create([
        'tenant_id' => null,
        'is_super_admin' => false,
        'role' => UserRole::Cashier,
    ]);

    // /dashboard redirect rules
    actingAs($superAdmin)->get('/dashboard')->assertRedirect('/admin/tenants');
    actingAs($unassignedUser)->get('/dashboard')->assertForbidden();

    // Self-demotion blocked on PUT /admin/users/{user}
    actingAs($superAdmin)
        ->put("/admin/users/{$superAdmin->id}", [
            'name' => $superAdmin->name,
            'email' => $superAdmin->email,
            'tenant_id' => $tenant->id,
            'is_super_admin' => false,
        ])
        ->assertRedirect('/admin/users');
    expect($superAdmin->fresh()->isSuperAdmin())->toBeTrue();

    // Super admin order attribution inside tenant context
    app()->instance('tenant', $tenant);
    $session = SaleSession::create([
        'user_id' => $superAdmin->id,
        'start_cash' => 10000,
        'start_date' => now(),
    ]);
    $order = SaleOrder::create([
        'session_id' => $session->id,
        'user_id' => $superAdmin->id,
        'receipt_number' => 'BOL-000001',
        'subtotal' => 1000,
        'discount_total' => 0,
        'total' => 1000,
        'status' => 'completed',
        'sale_date' => now(),
    ]);

    $loaded = SaleOrder::with('user')->find($order->id);
    expect($loaded->user)->not->toBeNull()
        ->and($loaded->user->id)->toBe($superAdmin->id);
});

test('disabled placeholder store route returns 404', function () {
    $tenant = Tenant::factory()->create(['slug' => 'tienda-no-store']);
    $owner = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Owner]);

    actingAs($owner)->get("/{$tenant->slug}/store")->assertNotFound();
});
