<?php

use Illuminate\Support\Facades\Route;
use Laravel\Fortify\Features;
use App\Http\Controllers\CustomerController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\ExpenseController;
use App\Http\Controllers\InventoryController;
use App\Http\Controllers\OfferController;
use App\Http\Controllers\POSController;
use App\Http\Controllers\PurchaseController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\SupplierController;

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('/', function () {
        return redirect('/dashboard');
    })->name('home');

    // Redirección para cuando un usuario recién inicia sesión o entra a la raíz protegida
    Route::get('dashboard', function (\Illuminate\Http\Request $request) {
        $user = $request->user();

        if ($user && $user->tenant_id && $user->tenant) {
            return redirect()->route('dashboard', ['tenant' => $user->tenant->slug]);
        }

        if ($user && $user->isSuperAdmin()) {
            return redirect()->route('admin.tenants.index');
        }

        abort(403, 'Usuario sin tienda asignada.');
    });

    // Rutas protegidas que requieren un Tenant en la URL
    Route::prefix('{tenant}')->middleware('tenant')->group(function () {
        Route::get('dashboard', [DashboardController::class, 'index'])->name('dashboard');

        // POS (solo owner, manager, cashier)
        Route::prefix('pos')->middleware('role:owner,manager,cashier')->group(function () {
            Route::get('/', [POSController::class, 'index'])->name('pos.index');
            Route::post('/start-session', [POSController::class, 'startSession'])->name('pos.start-session');
            Route::post('/end-session', [POSController::class, 'endSession'])->name('pos.end-session');
            Route::post('/checkout', [POSController::class, 'checkout'])
                ->middleware('throttle:60,1')
                ->name('pos.checkout');
            Route::post('/quick-product', [POSController::class, 'quickProduct'])
                ->middleware('role:owner,manager')
                ->name('pos.quick-product');
            Route::post('/cash-movement', [POSController::class, 'cashMovement'])->name('pos.cash-movement');
            Route::post('/orders/{saleOrder}/cancel', [POSController::class, 'cancelOrder'])
                ->middleware('role:owner,manager')
                ->name('pos.orders.cancel');
        });

        // Inventario
        Route::prefix('inventory')->group(function () {
            Route::get('/', [InventoryController::class, 'index'])->name('inventory.index');
            Route::get('/{product}/history', [InventoryController::class, 'history'])->name('inventory.history');
            Route::middleware('role:owner,manager,warehouse')->group(function () {
                Route::post('/', [InventoryController::class, 'store'])->name('inventory.store');
                Route::put('/{product}', [InventoryController::class, 'update'])->name('inventory.update');
                Route::delete('/{product}', [InventoryController::class, 'destroy'])->name('inventory.destroy');
                Route::get('/template/download', [InventoryController::class, 'importTemplate'])->name('inventory.template');
                Route::post('/import', [InventoryController::class, 'import'])
                    ->middleware('throttle:10,1')
                    ->name('inventory.import');
            });
        });

        // Compras
        Route::prefix('purchases')->middleware('role:owner,manager,warehouse')->group(function () {
            Route::get('/', [PurchaseController::class, 'index'])->name('purchases.index');
            Route::post('/', [PurchaseController::class, 'store'])->name('purchases.store');
            Route::get('/{purchase}', [PurchaseController::class, 'show'])->name('purchases.show');
        });

        // Proveedores
        Route::prefix('suppliers')->middleware('role:owner,manager,warehouse')->group(function () {
            Route::get('/', [SupplierController::class, 'index'])->name('suppliers.index');
            Route::post('/', [SupplierController::class, 'store'])->name('suppliers.store');
            Route::put('/{supplier}', [SupplierController::class, 'update'])->name('suppliers.update');
            Route::delete('/{supplier}', [SupplierController::class, 'destroy'])->name('suppliers.destroy');
            Route::get('/{supplier}/products', [SupplierController::class, 'products'])->name('suppliers.products');
        });

        // Reportes
        Route::prefix('reports')->middleware('role:owner,manager')->group(function () {
            Route::get('/', [ReportController::class, 'index'])->name('reports.index');
            Route::post('/generate', [ReportController::class, 'generate'])
                ->middleware('throttle:15,1')
                ->name('reports.generate');
        });

        // Ofertas
        Route::prefix('offers')->middleware('role:owner,manager')->group(function () {
            Route::get('/', [OfferController::class, 'index'])->name('offers.index');
            Route::post('/', [OfferController::class, 'store'])->name('offers.store');
            Route::put('/{id}', [OfferController::class, 'update'])->name('offers.update');
            Route::delete('/{id}', [OfferController::class, 'destroy'])->name('offers.destroy');
            Route::patch('/{id}/toggle', [OfferController::class, 'toggleActive'])->name('offers.toggle');
        });

        // Clientes y Fiado (solo owner, manager, cashier)
        Route::prefix('customers')->middleware('role:owner,manager,cashier')->group(function () {
            Route::get('/', [CustomerController::class, 'index'])->name('customers.index');
            Route::post('/', [CustomerController::class, 'store'])->name('customers.store');
            Route::put('/{customer}', [CustomerController::class, 'update'])->name('customers.update');
            Route::delete('/{customer}', [CustomerController::class, 'destroy'])
                ->middleware('role:owner,manager')
                ->name('customers.destroy');
            Route::post('/{customer}/payments', [CustomerController::class, 'addPayment'])->name('customers.payments');
        });

        // Gastos Operativos
        Route::prefix('expenses')->middleware('role:owner,manager')->group(function () {
            Route::get('/', [ExpenseController::class, 'index'])->name('expenses.index');
            Route::post('/', [ExpenseController::class, 'store'])->name('expenses.store');
            Route::delete('/{expense}', [ExpenseController::class, 'destroy'])->name('expenses.destroy');
        });
    });
});

require __DIR__ . '/settings.php';

// Rutas de Super Admin (Fuera del prefijo de tenant)
Route::prefix('admin')->name('admin.')->middleware(['auth', 'super-admin'])->group(function () {
    Route::get('/tenants', [\App\Http\Controllers\Admin\TenantController::class, 'index'])->name('tenants.index');
    Route::post('/tenants', [\App\Http\Controllers\Admin\TenantController::class, 'store'])->name('tenants.store');
    Route::put('/tenants/{tenant}', [\App\Http\Controllers\Admin\TenantController::class, 'update'])->name('tenants.update');
    
    Route::get('/users', [\App\Http\Controllers\Admin\UserController::class, 'index'])->name('users.index');
    Route::post('/users', [\App\Http\Controllers\Admin\UserController::class, 'store'])->name('users.store');
    Route::put('/users/{user}', [\App\Http\Controllers\Admin\UserController::class, 'update'])->name('users.update');
    Route::patch('/users/{user}/promote', [\App\Http\Controllers\Admin\UserController::class, 'promote'])->name('users.promote');
    Route::patch('/users/{user}/demote', [\App\Http\Controllers\Admin\UserController::class, 'demote'])->name('users.demote');
});
