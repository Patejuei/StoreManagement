<?php

namespace App\Http\Controllers;

use App\Models\Expense;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\ProductHistory;
use App\Models\Purchase;
use App\Models\SaleItem;
use App\Models\SaleOrder;
use App\Models\SalePayment;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function index(Request $request)
    {
        $canViewFinancials = $request->user()->hasRole('owner', 'manager');

        $monthParam = $request->query('month'); // format: YYYY-MM
        if (is_string($monthParam) && preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $monthParam)) {
            $startOfMonth = Carbon::createFromFormat('Y-m', $monthParam)->startOfMonth();
        } else {
            $startOfMonth = Carbon::now()->startOfMonth();
        }
        $endOfMonth = $startOfMonth->copy()->endOfMonth();

        // ═══════ DAILY SALES ═══════
        $dailySales = SaleOrder::select(
                DB::raw('DATE(sale_date) as date'),
                DB::raw('SUM(total) as total'),
                DB::raw('COUNT(*) as count')
            )
            ->where('status', 'completed')
            ->whereBetween('sale_date', [$startOfMonth, $endOfMonth])
            ->groupBy(DB::raw('DATE(sale_date)'))
            ->orderBy('date')
            ->get()
            ->map(fn ($row) => [
                'date' => $row->date,
                'total' => (int) $row->total,
                'count' => (int) $row->count,
            ]);

        // ═══════ SALES BY PAYMENT METHOD ═══════
        $salesByMethod = SalePayment::select(
                'sale_payments.payment_method',
                DB::raw('SUM(sale_payments.amount) as total'),
                DB::raw('COUNT(*) as count')
            )
            ->join('sale_orders', 'sale_orders.id', '=', 'sale_payments.sale_order_id')
            ->where('sale_orders.status', 'completed')
            ->whereBetween('sale_orders.sale_date', [$startOfMonth, $endOfMonth])
            ->groupBy('sale_payments.payment_method')
            ->get()
            ->map(fn ($row) => [
                'method' => $row->payment_method,
                'total' => (int) $row->total,
                'count' => (int) $row->count,
            ]);

        // ═══════ MONTHLY TOTALS & GROSS PROFIT ═══════
        $totalSales = SaleOrder::where('status', 'completed')
            ->whereBetween('sale_date', [$startOfMonth, $endOfMonth])
            ->sum('total');
        $totalSalesCount = SaleOrder::where('status', 'completed')
            ->whereBetween('sale_date', [$startOfMonth, $endOfMonth])
            ->count();

        $totalPurchases = 0;
        $grossProfit = 0;
        $totalExpenses = 0;
        $netProfit = 0;

        if ($canViewFinancials) {
            $totalPurchases = Purchase::whereBetween('purchase_date', [$startOfMonth, $endOfMonth])->sum('total');

            $grossProfit = (int) SaleItem::join('sale_orders', 'sale_orders.id', '=', 'sale_items.sale_order_id')
                ->where('sale_orders.status', 'completed')
                ->whereBetween('sale_orders.sale_date', [$startOfMonth, $endOfMonth])
                ->selectRaw('COALESCE(SUM(sale_items.total - (sale_items.unit_cost * sale_items.quantity)), 0) as profit')
                ->value('profit');

            $totalExpenses = (int) Expense::whereBetween('expense_date', [$startOfMonth->toDateString(), $endOfMonth->toDateString()])
                ->sum('amount');
            $netProfit = $grossProfit - $totalExpenses;
        }

        $expiringBatches = ProductBatch::with('product:id,name,sku')
            ->where('quantity', '>', 0)
            ->whereDate('expiration_date', '<=', now()->addDays(30)->toDateString())
            ->orderBy('expiration_date')
            ->limit(10)
            ->get();

        // ═══════ PRODUCT RANKINGS (by quantity sold) ═══════
        $topProducts = SaleItem::select(
                'sale_items.product_id',
                DB::raw('SUM(sale_items.quantity) as total_quantity'),
                DB::raw('SUM(sale_items.total) as total_revenue')
            )
            ->join('sale_orders', 'sale_orders.id', '=', 'sale_items.sale_order_id')
            ->where('sale_orders.status', 'completed')
            ->whereBetween('sale_orders.sale_date', [$startOfMonth, $endOfMonth])
            ->groupBy('sale_items.product_id')
            ->orderByDesc('total_quantity')
            ->limit(5)
            ->with('product:id,name,sku,image')
            ->get()
            ->map(fn ($row) => [
                'product_id' => $row->product_id,
                'name' => $row->product?->name ?? 'N/A',
                'sku' => $row->product?->sku,
                'total_quantity' => (int) $row->total_quantity,
                'total_revenue' => (int) $row->total_revenue,
            ]);

        $bottomProducts = SaleItem::select(
                'sale_items.product_id',
                DB::raw('SUM(sale_items.quantity) as total_quantity'),
                DB::raw('SUM(sale_items.total) as total_revenue')
            )
            ->join('sale_orders', 'sale_orders.id', '=', 'sale_items.sale_order_id')
            ->where('sale_orders.status', 'completed')
            ->whereBetween('sale_orders.sale_date', [$startOfMonth, $endOfMonth])
            ->groupBy('sale_items.product_id')
            ->orderBy('total_quantity')
            ->limit(5)
            ->with('product:id,name,sku,image')
            ->get()
            ->map(fn ($row) => [
                'product_id' => $row->product_id,
                'name' => $row->product?->name ?? 'N/A',
                'sku' => $row->product?->sku,
                'total_quantity' => (int) $row->total_quantity,
                'total_revenue' => (int) $row->total_revenue,
            ]);

        // ═══════ CRITICAL STOCK ═══════
        $criticalStock = Product::whereColumn('stock', '<=', 'critical_stock')
            ->where('is_active', true)
            ->orderBy('stock')
            ->limit(10)
            ->get(['id', 'name', 'sku', 'stock', 'critical_stock', 'price']);

        // ═══════ INVENTORY MOVEMENTS ═══════
        $movements = ProductHistory::select(
                'movement_type',
                DB::raw('COUNT(*) as count'),
                DB::raw('SUM(ABS(quantity_change)) as total_units')
            )
            ->whereBetween('created_at', [$startOfMonth, $endOfMonth])
            ->groupBy('movement_type')
            ->get()
            ->map(fn ($row) => [
                'type' => $row->movement_type,
                'count' => (int) $row->count,
                'total_units' => (int) $row->total_units,
            ]);

        // ═══════ DAILY MOVEMENTS ═══════
        $dailyMovements = ProductHistory::select(
                DB::raw('DATE(created_at) as date'),
                'movement_type',
                DB::raw('COUNT(*) as count')
            )
            ->whereBetween('created_at', [$startOfMonth, $endOfMonth])
            ->groupBy(DB::raw('DATE(created_at)'), 'movement_type')
            ->orderBy('date')
            ->get()
            ->groupBy('date')
            ->map(fn ($group, $date) => [
                'date' => $date,
                ...collect($group)->mapWithKeys(fn ($row) => [$row->movement_type => (int) $row->count])->toArray(),
            ])
            ->values();

        return Inertia::render('dashboard', [
            'currentMonth' => $startOfMonth->format('Y-m'),
            'canViewFinancials' => $canViewFinancials,
            'dailySales' => $dailySales,
            'salesByMethod' => $salesByMethod,
            'totalSales' => (int) $totalSales,
            'totalSalesCount' => (int) $totalSalesCount,
            'totalPurchases' => (int) $totalPurchases,
            'grossProfit' => $grossProfit,
            'totalExpenses' => $totalExpenses,
            'netProfit' => $netProfit,
            'expiringBatches' => $expiringBatches,
            'topProducts' => $topProducts,
            'bottomProducts' => $bottomProducts,
            'criticalStock' => $criticalStock,
            'movements' => $movements,
            'dailyMovements' => $dailyMovements,
        ]);
    }
}
