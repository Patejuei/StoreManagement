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
            'purchases' => Purchase::with(['supplier', 'user', 'items.product'])
                ->orderBy('created_at', 'desc')
                ->paginate(15)
                ->withQueryString(),
            'suppliers' => Supplier::where('is_active', true)->orderBy('name')->get(),
            'products' => Product::where('is_active', true)->orderBy('name')->get(),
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
                Rule::exists('suppliers', 'id')->where('tenant_id', $tenantId),
            ],
            'invoice_number' => 'nullable|string|max:255',
            'notes' => 'nullable|string',
            'items' => 'required|array|min:1',
            'items.*.product_id' => [
                'required',
                Rule::exists('products', 'id')->where('tenant_id', $tenantId),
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

            foreach ($request->items as $item) {
                $qty = (float) $item['quantity'];
                $unitCost = (int) $item['unit_cost'];
                $subtotal = (int) round($qty * $unitCost);

                PurchaseItem::create([
                    'purchase_id' => $purchase->id,
                    'product_id' => $item['product_id'],
                    'quantity' => $qty,
                    'unit_cost' => $unitCost,
                    'subtotal' => $subtotal,
                ]);

                // Update product stock & weighted average cost with pessimistic lock
                $product = Product::whereKey($item['product_id'])->lockForUpdate()->firstOrFail();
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
                    'product_id' => $item['product_id'],
                    'previous_stock' => $previousStock,
                    'quantity_change' => $qty,
                    'stock' => $newStock,
                    'movement_type' => 'purchase',
                    'price' => $unitCost,
                    'details' => "Compra de {$qty} — Factura: " . ($request->invoice_number ?? 'S/N'),
                ]);

                // Update product-supplier relationship (SQLite & MySQL compatible)
                if ($request->type === 'frequent' && $request->supplier_id) {
                    $exists = DB::table('product_supplier')
                        ->where('product_id', $item['product_id'])
                        ->where('supplier_id', $request->supplier_id)
                        ->exists();

                    if ($exists) {
                        DB::table('product_supplier')
                            ->where('product_id', $item['product_id'])
                            ->where('supplier_id', $request->supplier_id)
                            ->update([
                                'last_cost' => $item['unit_cost'],
                                'updated_at' => now(),
                            ]);
                    } else {
                        DB::table('product_supplier')->insert([
                            'product_id' => $item['product_id'],
                            'supplier_id' => $request->supplier_id,
                            'last_cost' => $item['unit_cost'],
                            'created_at' => now(),
                            'updated_at' => now(),
                        ]);
                    }
                }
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
