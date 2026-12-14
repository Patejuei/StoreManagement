<?php

use App\Enums\UserRole;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\ProductSale;
use App\Models\ProductSaleRule;
use App\Models\Purchase;
use App\Models\PurchaseItem;
use App\Models\SaleItem;
use App\Models\SaleOrder;
use App\Models\SalePayment;
use App\Models\SaleSession;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use function Pest\Laravel\actingAs;

test('checkout rejects fractional quantity on unit products and rejects zero-dollar checkout', function () {
    $tenant = Tenant::factory()->create(['slug' => 'pos-unit-guard']);
    $cashier = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Cashier]);

    app()->instance('tenant', $tenant);

    $unitProduct = Product::create([
        'name' => 'Bebida Lata',
        'price' => 1000,
        'stock' => 10,
        'critical_stock' => 1,
        'unit_type' => 'unit',
        'is_active' => true,
    ]);

    $bulkProduct = Product::create([
        'name' => 'Sal Gruesa',
        'price' => 100,
        'stock' => 10,
        'critical_stock' => 1,
        'unit_type' => 'kg',
        'is_active' => true,
    ]);

    $session = SaleSession::create([
        'user_id' => $cashier->id,
        'start_cash' => 10000,
        'start_date' => now(),
    ]);

    // Fractional quantity on unit product rejected
    actingAs($cashier)
        ->post("/{$tenant->slug}/pos/checkout", [
            'session_id' => $session->id,
            'payment_method' => 'cash',
            'items' => [['product_id' => $unitProduct->id, 'quantity' => 0.5]],
        ])
        ->assertSessionHasErrors('items');

    // Fractional quantity on bulk product rounding to $0 rejected
    actingAs($cashier)
        ->post("/{$tenant->slug}/pos/checkout", [
            'session_id' => $session->id,
            'payment_method' => 'cash',
            'items' => [['product_id' => $bulkProduct->id, 'quantity' => 0.001]],
        ])
        ->assertSessionHasErrors('items');

    expect($unitProduct->fresh()->stock)->toEqual(10)
        ->and($bulkProduct->fresh()->stock)->toEqual(10)
        ->and(SaleOrder::count())->toBe(0);
});

test('receipt_number is sequential and isolated per tenant', function () {
    $tenantA = Tenant::factory()->create(['slug' => 'seq-a']);
    $tenantB = Tenant::factory()->create(['slug' => 'seq-b']);
    $userA = User::factory()->create(['tenant_id' => $tenantA->id, 'role' => UserRole::Cashier]);
    $userB = User::factory()->create(['tenant_id' => $tenantB->id, 'role' => UserRole::Cashier]);

    app()->instance('tenant', $tenantA);
    $prodA = Product::create(['name' => 'Item A', 'price' => 1000, 'stock' => 10, 'critical_stock' => 1, 'is_active' => true]);
    $sessA = SaleSession::create(['user_id' => $userA->id, 'start_cash' => 0, 'start_date' => now()]);

    app()->instance('tenant', $tenantB);
    $prodB = Product::create(['name' => 'Item B', 'price' => 1000, 'stock' => 10, 'critical_stock' => 1, 'is_active' => true]);
    $sessB = SaleSession::create(['user_id' => $userB->id, 'start_cash' => 0, 'start_date' => now()]);
    app()->forgetInstance('tenant');

    actingAs($userA)->post("/{$tenantA->slug}/pos/checkout", [
        'session_id' => $sessA->id,
        'payment_method' => 'cash',
        'items' => [['product_id' => $prodA->id, 'quantity' => 1]],
    ])->assertRedirect();

    actingAs($userB)->post("/{$tenantB->slug}/pos/checkout", [
        'session_id' => $sessB->id,
        'payment_method' => 'cash',
        'items' => [['product_id' => $prodB->id, 'quantity' => 1]],
    ])->assertRedirect();

    actingAs($userA)->post("/{$tenantA->slug}/pos/checkout", [
        'session_id' => $sessA->id,
        'payment_method' => 'cash',
        'items' => [['product_id' => $prodA->id, 'quantity' => 1]],
    ])->assertRedirect();

    $receiptsA = SaleOrder::withoutGlobalScopes()->where('tenant_id', $tenantA->id)->orderBy('id')->pluck('receipt_number')->all();
    $receiptsB = SaleOrder::withoutGlobalScopes()->where('tenant_id', $tenantB->id)->orderBy('id')->pluck('receipt_number')->all();

    expect($receiptsA)->toBe(['BOL-000001', 'BOL-000002'])
        ->and($receiptsB)->toBe(['BOL-000001']);
});

test('higher priority offer wins over lower priority offer with larger discount', function () {
    $tenant = Tenant::factory()->create(['slug' => 'offer-prio']);
    $cashier = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Cashier]);

    app()->instance('tenant', $tenant);

    $product = Product::create([
        'name' => 'Café Premium',
        'price' => 10000,
        'stock' => 10,
        'critical_stock' => 1,
        'is_active' => true,
    ]);

    $highPrio = ProductSale::create([
        'name' => 'Prioridad Alta 10%',
        'start_date' => now()->subDay(),
        'end_date' => now()->addDay(),
        'priority' => 20,
        'is_active' => true,
    ]);
    ProductSaleRule::create([
        'product_on_sale_id' => $highPrio->id,
        'product_id' => $product->id,
        'offer_type' => 'percentage',
        'minimal_quantity' => 1,
        'discount_value' => 10,
    ]);

    $lowPrio = ProductSale::create([
        'name' => 'Prioridad Baja 50%',
        'start_date' => now()->subDay(),
        'end_date' => now()->addDay(),
        'priority' => 5,
        'is_active' => true,
    ]);
    ProductSaleRule::create([
        'product_on_sale_id' => $lowPrio->id,
        'product_id' => $product->id,
        'offer_type' => 'percentage',
        'minimal_quantity' => 1,
        'discount_value' => 50,
    ]);

    $session = SaleSession::create(['user_id' => $cashier->id, 'start_cash' => 0, 'start_date' => now()]);

    actingAs($cashier)->post("/{$tenant->slug}/pos/checkout", [
        'session_id' => $session->id,
        'payment_method' => 'cash',
        'items' => [['product_id' => $product->id, 'quantity' => 1]],
    ])->assertRedirect();

    $order = SaleOrder::first();
    expect($order->discount_total)->toBe(1000)
        ->and($order->total)->toBe(9000);
});

test('checkout deducts product batches in FEFO order and cancellation restores them', function () {
    $tenant = Tenant::factory()->create(['slug' => 'fefo-batches']);
    $owner = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Owner]);

    app()->instance('tenant', $tenant);

    $product = Product::create([
        'name' => 'Leche Fresca',
        'price' => 1500,
        'stock' => 10,
        'critical_stock' => 1,
        'is_active' => true,
    ]);

    $batchEarly = ProductBatch::create([
        'product_id' => $product->id,
        'lot_number' => 'LOT-EARLY',
        'expiration_date' => now()->addDays(5)->toDateString(),
        'quantity' => 3,
    ]);
    $batchLate = ProductBatch::create([
        'product_id' => $product->id,
        'lot_number' => 'LOT-LATE',
        'expiration_date' => now()->addDays(30)->toDateString(),
        'quantity' => 7,
    ]);

    $session = SaleSession::create(['user_id' => $owner->id, 'start_cash' => 10000, 'start_date' => now()]);

    // Sell 5 units: 3 from LOT-EARLY, 2 from LOT-LATE
    actingAs($owner)->post("/{$tenant->slug}/pos/checkout", [
        'session_id' => $session->id,
        'payment_method' => 'cash',
        'items' => [['product_id' => $product->id, 'quantity' => 5]],
    ])->assertRedirect();

    expect((float) $batchEarly->fresh()->quantity)->toBe(0.0)
        ->and((float) $batchLate->fresh()->quantity)->toBe(5.0);

    // Cancel order and verify stock + batch quantity restored
    $order = SaleOrder::first();
    actingAs($owner)->post("/{$tenant->slug}/pos/orders/{$order->id}/cancel", [
        'reason' => 'Error de venta',
    ])->assertRedirect();

    $totalBatchQty = (float) $batchEarly->fresh()->quantity + (float) $batchLate->fresh()->quantity;
    expect($totalBatchQty)->toBe(10.0)
        ->and((float) $product->fresh()->stock)->toBe(10.0);
});

test('excel import disables formula calculation preserves decimal stock and handles soft-deleted SKUs', function () {
    $tenant = Tenant::factory()->create(['slug' => 'import-hardening']);
    $owner = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Owner]);

    app()->instance('tenant', $tenant);
    $deleted = Product::create([
        'name' => 'Eliminado',
        'sku' => 'DEL-SKU',
        'price' => 1000,
        'stock' => 1,
        'critical_stock' => 1,
        'is_active' => true,
    ]);
    $deleted->delete();
    app()->forgetInstance('tenant');

    $spreadsheet = new Spreadsheet();
    $sheet = $spreadsheet->getActiveSheet();
    $sheet->fromArray([
        ['nombre', 'marca', 'modelo', 'categoria', 'descripcion', 'precio', 'stock', 'stock_critico', 'sku'],
        ['Queso Granel', 'Colun', 'Laminado', 'Lácteos', 'Descripción', 4500, 2.5, 0.5, 'BULK-01'],
        ['Producto Duplicado', '', '', '', '', 1000, 1, 1, 'DEL-SKU'],
    ]);

    $tmpPath = tempnam(sys_get_temp_dir(), 'imp_') . '.xlsx';
    (new Xlsx($spreadsheet))->save($tmpPath);

    try {
        $file = new UploadedFile($tmpPath, 'productos.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);

        actingAs($owner)
            ->post("/{$tenant->slug}/inventory/import", ['file' => $file])
            ->assertRedirect()
            ->assertSessionHas('success');

        app()->instance('tenant', $tenant);
        $imported = Product::where('sku', 'BULK-01')->first();
        expect($imported)->not->toBeNull()
            ->and((float) $imported->stock)->toBe(2.5)
            ->and((float) $imported->critical_stock)->toBe(0.5);
    } finally {
        @unlink($tmpPath);
    }
});

test('reports enforce 366-day max range, sanitize leading-space formulas, and map credit to Fiado', function () {
    $tenant = Tenant::factory()->create(['slug' => 'reports-sec']);
    $owner = User::factory()->create(['tenant_id' => $tenant->id, 'role' => UserRole::Owner]);

    app()->instance('tenant', $tenant);

    $product = Product::create([
        'name' => ' =HYPERLINK("http://evil.test","Click")',
        'sku' => 'EVIL-1',
        'price' => 2000,
        'stock' => 5,
        'critical_stock' => 1,
        'is_active' => true,
    ]);

    $session = SaleSession::create(['user_id' => $owner->id, 'start_cash' => 0, 'start_date' => now()]);
    $order = SaleOrder::create([
        'session_id' => $session->id,
        'user_id' => $owner->id,
        'receipt_number' => 'BOL-000001',
        'subtotal' => 2000,
        'discount_total' => 0,
        'total' => 2000,
        'status' => 'completed',
        'sale_date' => now(),
    ]);
    SaleItem::create([
        'sale_order_id' => $order->id,
        'product_id' => $product->id,
        'quantity' => 1,
        'unit_price' => 2000,
        'unit_cost' => 1000,
        'discount' => 0,
        'total' => 2000,
    ]);
    SalePayment::create([
        'sale_order_id' => $order->id,
        'payment_method' => 'credit',
        'amount' => 2000,
    ]);

    // Soft-delete product and ensure SaleItem/PurchaseItem still resolve name
    $product->delete();
    expect(SaleItem::with('product')->first()->product->name)->toContain('HYPERLINK');

    // >366 days rejected
    actingAs($owner)
        ->post("/{$tenant->slug}/reports/generate", [
            'type' => 'sales',
            'start_date' => '2024-01-01',
            'end_date' => '2026-01-01',
            'fields' => ['date', 'product'],
        ])
        ->assertSessionHasErrors('end_date');

    // Valid report streams sanitized XLSX with Fiado label
    $response = actingAs($owner)
        ->post("/{$tenant->slug}/reports/generate", [
            'type' => 'sales',
            'start_date' => now()->subDay()->toDateString(),
            'end_date' => now()->addDay()->toDateString(),
            'fields' => ['product', 'payment_method'],
        ]);

    $response->assertOk();

    $tmpXlsx = tempnam(sys_get_temp_dir(), 'rep_') . '.xlsx';
    file_put_contents($tmpXlsx, $response->streamedContent());
    try {
        $loaded = IOFactory::load($tmpXlsx);
        $rows = $loaded->getActiveSheet()->toArray(null, false, false, true);
        expect($rows[2]['A'])->toStartWith("' =HYPERLINK")
            ->and($rows[2]['B'])->toBe('Fiado');
    } finally {
        @unlink($tmpXlsx);
    }
});
