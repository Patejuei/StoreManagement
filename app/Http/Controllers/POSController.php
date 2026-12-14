<?php

namespace App\Http\Controllers;

use App\Models\CashMovement;
use App\Models\Customer;
use App\Models\Product;
use App\Models\ProductHistory;
use App\Models\ProductSale;
use App\Models\SaleItem;
use App\Models\SaleOrder;
use App\Models\SalePayment;
use App\Models\SaleSession;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class POSController extends Controller
{
    public function index()
    {
        $activeSession = SaleSession::where('user_id', auth()->id())
            ->whereNull('end_date')
            ->first();

        return Inertia::render('pos/index', [
            'products' => Product::where('is_active', true)->orderBy('name')->get(),
            'customers' => Customer::where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'rut', 'credit_limit', 'balance']),
            'activeSession' => $activeSession,
            'cashMovements' => $activeSession
                ? $activeSession->cashMovements()->orderByDesc('id')->get()
                : [],
            'recentOrders' => SaleOrder::with(['items.product', 'payments', 'user:id,name'])
                ->orderByDesc('id')
                ->limit(15)
                ->get(),
            'activeOffers' => ProductSale::where('is_active', true)
                ->where('start_date', '<=', now())
                ->where(function ($q) {
                    $q->whereNull('end_date')
                        ->orWhere('end_date', '>', now());
                })
                ->with('rules.product')
                ->orderBy('priority', 'desc')
                ->get(),
        ]);
    }

    public function startSession(Request $request)
    {
        $request->validate([
            'start_cash' => 'required|integer|min:0',
        ]);

        // Close any existing open session for this user
        SaleSession::where('user_id', auth()->id())
            ->whereNull('end_date')
            ->update(['end_date' => now()]);

        SaleSession::create([
            'user_id' => auth()->id(),
            'start_cash' => $request->start_cash,
            'start_date' => now(),
        ]);

        return redirect()->back()->with('success', 'Sesión de caja iniciada correctamente.');
    }

    public function cashMovement(Request $request)
    {
        $tenantId = app('tenant')->id;

        $validated = $request->validate([
            'session_id' => [
                'required',
                Rule::exists('sale_sessions', 'id')
                    ->where('tenant_id', $tenantId)
                    ->where('user_id', auth()->id())
                    ->whereNull('end_date'),
            ],
            'type' => 'required|in:in,out',
            'amount' => 'required|integer|min:1',
            'reason' => 'required|string|max:255',
        ]);

        CashMovement::create([
            'session_id' => $validated['session_id'],
            'user_id' => auth()->id(),
            'type' => $validated['type'],
            'amount' => $validated['amount'],
            'reason' => $validated['reason'],
        ]);

        return redirect()->back()->with('success', 'Movimiento de caja registrado.');
    }

    public function endSession(Request $request)
    {
        $tenantId = app('tenant')->id;

        $validated = $request->validate([
            'session_id' => [
                'required',
                Rule::exists('sale_sessions', 'id')
                    ->where('tenant_id', $tenantId)
                    ->where('user_id', auth()->id())
                    ->whereNull('end_date'),
            ],
            'end_cash' => 'required|integer|min:0',
            'closing_notes' => 'nullable|string|max:500',
        ]);

        DB::transaction(function () use ($validated) {
            $session = SaleSession::whereKey($validated['session_id'])
                ->where('user_id', auth()->id())
                ->whereNull('end_date')
                ->lockForUpdate()
                ->firstOrFail();

            $cashIn = (int) $session->cashMovements()->where('type', 'in')->sum('amount');
            $cashOut = (int) $session->cashMovements()->where('type', 'out')->sum('amount');
            $expectedCash = (int) $session->start_cash + (int) $session->total_cash_sales + $cashIn - $cashOut;
            $difference = (int) $validated['end_cash'] - $expectedCash;

            $session->update([
                'end_date' => now(),
                'end_cash' => $validated['end_cash'],
                'expected_cash' => $expectedCash,
                'cash_difference' => $difference,
                'closing_notes' => $validated['closing_notes'] ?? null,
            ]);
        });

        return redirect()->back()->with('success', 'Sesión de caja cerrada correctamente.');
    }

    public function checkout(Request $request)
    {
        $tenantId = app('tenant')->id;

        $validated = $request->validate([
            'session_id' => [
                'required',
                Rule::exists('sale_sessions', 'id')
                    ->where('tenant_id', $tenantId)
                    ->where('user_id', auth()->id())
                    ->whereNull('end_date'),
            ],
            'customer_id' => [
                'nullable',
                Rule::exists('customers', 'id')
                    ->where('tenant_id', $tenantId)
                    ->where('is_active', true),
            ],
            'items' => 'required|array|min:1',
            'items.*.product_id' => [
                'required',
                Rule::exists('products', 'id')
                    ->where('tenant_id', $tenantId)
                    ->where('is_active', true),
            ],
            'items.*.quantity' => 'required|numeric|min:0.001',
            'payment_method' => 'required_without:payments|nullable|in:cash,card,transfer,credit',
            'payments' => 'required_without:payment_method|nullable|array|min:1',
            'payments.*.payment_method' => 'required|in:cash,card,transfer,credit',
            'payments.*.amount' => 'required|integer|min:1',
        ]);

        $order = DB::transaction(function () use ($validated) {
            $session = SaleSession::whereKey($validated['session_id'])
                ->where('user_id', auth()->id())
                ->whereNull('end_date')
                ->lockForUpdate()
                ->firstOrFail();

            $requestedQuantities = [];
            foreach ($validated['items'] as $item) {
                $pid = (int) $item['product_id'];
                $requestedQuantities[$pid] = ($requestedQuantities[$pid] ?? 0.0) + (float) $item['quantity'];
            }

            $products = Product::whereIn('id', array_keys($requestedQuantities))
                ->where('is_active', true)
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            foreach ($requestedQuantities as $pid => $totalQty) {
                $product = $products->get($pid);
                if (!$product) {
                    throw ValidationException::withMessages([
                        'items' => 'Uno de los productos seleccionados no está disponible.',
                    ]);
                }
                if ((float) $product->stock < $totalQty) {
                    throw ValidationException::withMessages([
                        'items' => "Stock insuficiente para {$product->name} (disponible: {$product->stock}).",
                    ]);
                }
            }

            $activeOffers = ProductSale::where('is_active', true)
                ->where('start_date', '<=', now())
                ->where(function ($q) {
                    $q->whereNull('end_date')
                        ->orWhere('end_date', '>', now());
                })
                ->with('rules')
                ->orderBy('priority', 'desc')
                ->get();

            $subtotal = 0;
            $discountTotal = 0;
            $grandTotal = 0;
            $preparedItems = [];

            foreach ($requestedQuantities as $pid => $qty) {
                $product = $products->get($pid);
                $unitPrice = (int) $product->price;
                $unitCost = (int) ($product->cost_price ?? 0);
                $itemSubtotal = (int) round($unitPrice * $qty);
                $bestDiscount = $this->calculateBestDiscount($activeOffers, $pid, $qty, $unitPrice);
                $itemTotal = max(0, $itemSubtotal - $bestDiscount);

                $subtotal += $itemSubtotal;
                $discountTotal += $bestDiscount;
                $grandTotal += $itemTotal;

                $preparedItems[] = [
                    'product' => $product,
                    'quantity' => $qty,
                    'unit_price' => $unitPrice,
                    'unit_cost' => $unitCost,
                    'discount' => $bestDiscount,
                    'total' => $itemTotal,
                ];
            }

            // Normalize payments (mixed or single)
            $payments = !empty($validated['payments'])
                ? $validated['payments']
                : [['payment_method' => $validated['payment_method'], 'amount' => $grandTotal]];

            $paymentsSum = array_sum(array_map(fn ($p) => (int) $p['amount'], $payments));
            if ($paymentsSum !== $grandTotal) {
                throw ValidationException::withMessages([
                    'payments' => "La suma de los pagos (\${$paymentsSum}) no coincide con el total de la venta (\${$grandTotal}).",
                ]);
            }

            $creditAmount = array_sum(array_map(
                fn ($p) => $p['payment_method'] === 'credit' ? (int) $p['amount'] : 0,
                $payments
            ));

            $customer = null;
            if ($creditAmount > 0) {
                if (empty($validated['customer_id'])) {
                    throw ValidationException::withMessages([
                        'customer_id' => 'Debes seleccionar un cliente para ventas al fiado.',
                    ]);
                }

                $customer = Customer::whereKey($validated['customer_id'])
                    ->lockForUpdate()
                    ->firstOrFail();

                if (((int) $customer->balance + $creditAmount) > (int) $customer->credit_limit) {
                    $available = max(0, (int) $customer->credit_limit - (int) $customer->balance);
                    throw ValidationException::withMessages([
                        'customer_id' => "El monto fiado (\${$creditAmount}) excede el crédito disponible de {$customer->name} (\${$available}).",
                    ]);
                }

                $customer->increment('balance', $creditAmount);
            }

            $nextSeq = ((int) SaleOrder::max('id')) + 1;
            $receiptNumber = 'B-' . str_pad((string) $nextSeq, 6, '0', STR_PAD_LEFT);

            $order = SaleOrder::create([
                'session_id' => $session->id,
                'user_id' => auth()->id(),
                'customer_id' => $validated['customer_id'] ?? null,
                'receipt_number' => $receiptNumber,
                'subtotal' => $subtotal,
                'discount_total' => $discountTotal,
                'total' => $grandTotal,
                'status' => 'completed',
                'sale_date' => now(),
            ]);

            $paymentLabels = collect($payments)
                ->pluck('payment_method')
                ->unique()
                ->map(fn ($m) => ucfirst($m))
                ->implode(' + ');

            foreach ($preparedItems as $item) {
                /** @var Product $product */
                $product = $item['product'];

                SaleItem::create([
                    'sale_order_id' => $order->id,
                    'product_id' => $product->id,
                    'quantity' => $item['quantity'],
                    'unit_price' => $item['unit_price'],
                    'unit_cost' => $item['unit_cost'],
                    'discount' => $item['discount'],
                    'total' => $item['total'],
                ]);

                $previousStock = (float) $product->stock;
                $newStock = round($previousStock - $item['quantity'], 3);
                $product->update(['stock' => $newStock]);

                ProductHistory::create([
                    'product_id' => $product->id,
                    'previous_stock' => $previousStock,
                    'quantity_change' => -$item['quantity'],
                    'stock' => $newStock,
                    'movement_type' => 'sale',
                    'price' => $item['unit_price'],
                    'details' => "Boleta {$receiptNumber} ({$item['quantity']}) — {$paymentLabels}",
                ]);
            }

            foreach ($payments as $p) {
                SalePayment::create([
                    'sale_order_id' => $order->id,
                    'payment_method' => $p['payment_method'],
                    'amount' => (int) $p['amount'],
                ]);

                $totalField = match ($p['payment_method']) {
                    'cash' => 'total_cash_sales',
                    'card' => 'total_card_sales',
                    'transfer' => 'total_transfer_sales',
                    'credit' => null,
                };
                if ($totalField) {
                    $session->increment($totalField, (int) $p['amount']);
                }
            }

            $session->increment('total_sales', $grandTotal);

            return $order;
        });

        return redirect()->back()->with('success', "Venta {$order->receipt_number} registrada exitosamente.");
    }

    public function cancelOrder(Request $request, SaleOrder $saleOrder)
    {
        $validated = $request->validate([
            'reason' => 'required|string|max:255',
        ]);

        DB::transaction(function () use ($saleOrder, $validated) {
            $order = SaleOrder::whereKey($saleOrder->id)
                ->with(['items', 'payments'])
                ->lockForUpdate()
                ->firstOrFail();

            if ($order->status !== 'completed') {
                throw ValidationException::withMessages([
                    'order' => 'Esta boleta ya fue anulada previamente.',
                ]);
            }

            $order->update([
                'status' => 'cancelled',
                'cancelled_at' => now(),
                'cancelled_by' => auth()->id(),
                'cancellation_reason' => $validated['reason'],
            ]);

            foreach ($order->items as $item) {
                $product = Product::whereKey($item->product_id)->lockForUpdate()->first();
                if ($product) {
                    $previousStock = (float) $product->stock;
                    $newStock = round($previousStock + (float) $item->quantity, 3);
                    $product->update(['stock' => $newStock]);

                    ProductHistory::create([
                        'product_id' => $product->id,
                        'previous_stock' => $previousStock,
                        'quantity_change' => (float) $item->quantity,
                        'stock' => $newStock,
                        'movement_type' => 'return',
                        'price' => $item->unit_price,
                        'details' => "Anulación {$order->receipt_number}: {$validated['reason']}",
                    ]);
                }
            }

            $session = SaleSession::whereKey($order->session_id)->lockForUpdate()->first();
            foreach ($order->payments as $payment) {
                if ($payment->payment_method === 'credit' && $order->customer_id) {
                    $customer = Customer::whereKey($order->customer_id)->lockForUpdate()->first();
                    if ($customer) {
                        $customer->update([
                            'balance' => max(0, (int) $customer->balance - (int) $payment->amount),
                        ]);
                    }
                    continue;
                }

                if ($session) {
                    $totalField = match ($payment->payment_method) {
                        'cash' => 'total_cash_sales',
                        'card' => 'total_card_sales',
                        'transfer' => 'total_transfer_sales',
                        default => null,
                    };
                    if ($totalField) {
                        $session->decrement($totalField, (int) $payment->amount);
                    }
                }
            }

            if ($session) {
                $session->decrement('total_sales', (int) $order->total);
            }
        });

        return redirect()->back()->with('success', "Boleta {$saleOrder->receipt_number} anulada y stock revertido.");
    }

    private function calculateBestDiscount($activeOffers, int $productId, float $quantity, int $unitPrice): int
    {
        $bestDiscount = 0;
        $itemSubtotal = (int) round($unitPrice * $quantity);

        foreach ($activeOffers as $offer) {
            foreach ($offer->rules as $rule) {
                if ((int) $rule->product_id === $productId && $quantity >= (float) $rule->minimal_quantity) {
                    $discount = $rule->offer_type === 'percentage'
                        ? (int) floor(($itemSubtotal * (float) $rule->discount_value) / 100)
                        : (int) floor((float) $rule->discount_value * $quantity);

                    if ($discount > $bestDiscount) {
                        $bestDiscount = $discount;
                    }
                }
            }
        }

        return min($bestDiscount, $itemSubtotal);
    }

    public function quickProduct(Request $request)
    {
        $tenantId = app('tenant')->id;

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'price' => 'required|integer|min:0',
            'stock' => 'required|integer|min:1',
            'sku' => [
                'required',
                'string',
                'max:255',
                Rule::unique('products', 'sku')->where('tenant_id', $tenantId),
            ],
            'description' => 'nullable|string',
        ]);

        DB::transaction(function () use ($validated) {
            $product = Product::create([
                'name' => $validated['name'],
                'price' => $validated['price'],
                'cost_price' => 0,
                'stock' => $validated['stock'],
                'critical_stock' => 1,
                'sku' => $validated['sku'],
                'description' => $validated['description'] ?? null,
                'is_active' => true,
            ]);

            ProductHistory::create([
                'product_id' => $product->id,
                'previous_stock' => 0,
                'quantity_change' => $product->stock,
                'stock' => $product->stock,
                'movement_type' => 'initial',
                'price' => $product->price,
                'details' => 'Alta rápida en POS con stock inicial de ' . $product->stock,
            ]);
        });

        return redirect()->back()->with('success', 'Producto registrado exitosamente.');
    }
}
