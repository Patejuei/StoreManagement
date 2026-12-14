<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\ProductHistory;
use App\Models\Purchase;
use App\Models\PurchaseItem;
use App\Models\Supplier;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class PurchaseController extends Controller
{
    public function index()
    {
        return Inertia::render('purchases/index', [
            'purchases' => Purchase::with(['supplier:id,name', 'user:id,name', 'items.product:id,name,sku'])
                ->orderBy('created_at', 'desc')
                ->paginate(15)
                ->withQueryString(),
            'suppliers' => Supplier::where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'rut']),
            'products' => Product::where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'sku', 'cost_price', 'unit_type']),
        ]);
    }

    public function store(Request $request)
    {
        $tenantId = app('tenant')->id;

        $request->validate([
            'type' => 'required|in:frequent,external',
            'supplier_id' => [
                'required_if:type,frequent',
                'nullable',
                Rule::exists('suppliers', 'id')->where('tenant_id', $tenantId)->whereNull('deleted_at'),
            ],
            'invoice_number' => 'nullable|string|max:255',
            'notes' => 'nullable|string',
            'items' => 'required|array|min:1',
            'items.*.product_id' => [
                'required',
                Rule::exists('products', 'id')->where('tenant_id', $tenantId)->whereNull('deleted_at'),
            ],
            'items.*.quantity' => 'required|numeric|min:0.001',
            'items.*.unit_cost' => 'required|integer|min:0',
            'items.*.lot_number' => 'nullable|string|max:100',
            'items.*.expiration_date' => 'nullable|date',
        ]);

        DB::transaction(function () use ($request) {
            $total = 0;

            foreach ($request->items as $item) {
                $total += (int) round((float) $item['quantity'] * (int) $item['unit_cost']);
            }

            $purchase = Purchase::create([
                'supplier_id' => $request->type === 'frequent' ? $request->supplier_id : null,
                'user_id' => auth()->id(),
                'invoice_number' => $request->invoice_number,
                'total' => $total,
                'purchase_date' => now(),
                'type' => $request->type,
                'notes' => $request->notes,
            ]);

            $productIds = collect($request->items)->pluck('product_id')->map(fn ($id) => (int) $id)->unique()->sort()->values()->all();
            $lockedProducts = Product::whereIn('id', $productIds)
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            $supplierUpserts = [];
            $now = now();

            foreach ($request->items as $item) {
                $qty = round((float) $item['quantity'], 3);
                $unitCost = (int) $item['unit_cost'];
                $subtotal = (int) round($qty * $unitCost);
                $pid = (int) $item['product_id'];

                PurchaseItem::create([
                    'purchase_id' => $purchase->id,
                    'product_id' => $pid,
                    'quantity' => $qty,
                    'unit_cost' => $unitCost,
                    'subtotal' => $subtotal,
                ]);

                $product = $lockedProducts->get($pid);
                if (! $product) {
                    throw new \RuntimeException('Producto no encontrado durante la compra.');
                }

                $previousStock = (float) $product->stock;
                $newStock = round($previousStock + $qty, 3);

                $effectivePrevStock = max(0.0, $previousStock);
                $weightedCost = ($effectivePrevStock + $qty) > 0
                    ? (int) round((($effectivePrevStock * (int) $product->cost_price) + ($qty * $unitCost)) / ($effectivePrevStock + $qty))
                    : $unitCost;

                $product->update([
                    'stock' => $newStock,
                    'cost_price' => $weightedCost,
                ]);

                if (!empty($item['expiration_date'])) {
                    ProductBatch::create([
                        'product_id' => $product->id,
                        'lot_number' => $item['lot_number'] ?? null,
                        'expiration_date' => $item['expiration_date'],
                        'quantity' => $qty,
                    ]);
                }

                // Record in product history
                ProductHistory::create([
                    'product_id' => $pid,
                    'previous_stock' => $previousStock,
                    'quantity_change' => $qty,
                    'stock' => $newStock,
                    'movement_type' => 'purchase',
                    'price' => $unitCost,
                    'details' => "Compra de {$qty} — Factura: " . ($request->invoice_number ?? 'S/N'),
                ]);

                if ($request->type === 'frequent' && $request->supplier_id) {
                    $supplierUpserts[$pid] = [
                        'product_id' => $pid,
                        'supplier_id' => (int) $request->supplier_id,
                        'last_cost' => $unitCost,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                }
            }

            if ($supplierUpserts !== []) {
                DB::table('product_supplier')->upsert(
                    array_values($supplierUpserts),
                    ['product_id', 'supplier_id'],
                    ['last_cost', 'updated_at']
                );
            }
        });

        return redirect()->back()->with('success', 'Compra registrada exitosamente.');
    }

    public function show(Purchase $purchase)
    {
        return response()->json(
            $purchase->load(['supplier', 'user', 'items.product'])
        );
    }
}
