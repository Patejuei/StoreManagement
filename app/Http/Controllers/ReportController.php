<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\Purchase;
use App\Models\SaleItem;
use App\Models\SaleSession;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Style\Alignment;

class ReportController extends Controller
{
    private const ALLOWED_FIELDS = [
        'sales' => ['date', 'product', 'sku', 'quantity', 'price', 'total', 'payment_method'],
        'cash_flow' => ['session_date', 'user', 'start_cash', 'end_cash', 'cash_sales', 'card_sales', 'transfer_sales', 'total_sales'],
        'inventory' => ['name', 'sku', 'brand', 'category', 'price', 'stock', 'critical_stock', 'status'],
        'purchases' => ['date', 'supplier', 'invoice', 'type', 'total', 'items_count'],
    ];

    public function index()
    {
        return Inertia::render('reports/index');
    }

    public function generate(Request $request)
    {
        $request->validate([
            'type' => 'required|in:sales,cash_flow,inventory,purchases',
            'start_date' => 'required|date',
            'end_date' => 'required|date|after_or_equal:start_date',
            'fields' => 'required|array|min:1',
        ]);

        $type = $request->input('type');
        $request->validate([
            'fields.*' => ['required', 'string', Rule::in(self::ALLOWED_FIELDS[$type])],
        ]);

        $start = Carbon::parse($request->input('start_date'));
        $end = Carbon::parse($request->input('end_date'));
        if ($type !== 'inventory' && $start->diffInDays($end) > 366) {
            throw ValidationException::withMessages([
                'end_date' => 'El rango máximo permitido para reportes es de 366 días.',
            ]);
        }

        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();

        $startDate = $start->toDateString();
        $endDate = $end->toDateString() . ' 23:59:59';
        $fields = array_values(array_unique($request->input('fields')));

        match ($type) {
            'sales' => $this->buildSalesReport($sheet, $startDate, $endDate, $fields),
            'cash_flow' => $this->buildCashFlowReport($sheet, $startDate, $endDate, $fields),
            'inventory' => $this->buildInventoryReport($sheet, $fields),
            'purchases' => $this->buildPurchasesReport($sheet, $startDate, $endDate, $fields),
        };

        // Style the header row
        $lastCol = $sheet->getHighestColumn();
        $headerRange = "A1:{$lastCol}1";
        $sheet->getStyle($headerRange)->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => 'D4930D'],
            ],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER],
        ]);

        // Auto-size columns
        foreach (range('A', $lastCol) as $col) {
            $sheet->getColumnDimension($col)->setAutoSize(true);
        }

        $titles = [
            'sales' => 'Reporte_Ventas',
            'cash_flow' => 'Reporte_Flujo_Caja',
            'inventory' => 'Reporte_Inventario',
            'purchases' => 'Reporte_Compras',
        ];

        $tenantSlug = app('tenant')->slug ?? 'default';
        $filename = $titles[$type] . '_' . $tenantSlug . '_' . date('Y-m-d_His') . '.xlsx';
        $writer = new Xlsx($spreadsheet);

        return response()->streamDownload(function () use ($writer) {
            $writer->save('php://output');
        }, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ]);
    }

    private function sanitizeCell(mixed $value): mixed
    {
        if (is_string($value) && preg_match('/^\s*[=+\-@\t\r\n|]/', $value)) {
            return "'" . $value;
        }

        return $value;
    }

    private function buildSalesReport($sheet, $startDate, $endDate, $fields)
    {
        $sheet->setTitle('Ventas');

        $headers = [];
        $fieldMap = [
            'date' => 'Fecha',
            'product' => 'Producto',
            'sku' => 'SKU',
            'quantity' => 'Cantidad',
            'price' => 'Precio Unit.',
            'total' => 'Total',
            'payment_method' => 'Método de Pago',
        ];

        $col = 'A';
        foreach ($fields as $f) {
            if (isset($fieldMap[$f])) {
                $sheet->setCellValue("{$col}1", $fieldMap[$f]);
                $headers[$f] = $col;
                $col++;
            }
        }

        $items = SaleItem::with(['product', 'order.payments'])
            ->whereHas('order', function ($q) use ($startDate, $endDate) {
                $q->where('status', 'completed')
                    ->whereBetween('sale_date', [$startDate, $endDate]);
            })
            ->orderBy('id')
            ->lazy(500);

        $methods = [
            'cash' => 'Efectivo',
            'card' => 'Tarjeta',
            'transfer' => 'Transferencia',
            'credit' => 'Fiado',
        ];
        $row = 2;
        foreach ($items as $item) {
            $paymentLabel = $item->order?->payments
                ->map(fn ($p) => $methods[$p->payment_method] ?? $p->payment_method)
                ->unique()
                ->implode(' + ') ?? '';

            foreach ($headers as $field => $col) {
                $value = match ($field) {
                    'date' => $item->order?->sale_date?->format('Y-m-d H:i'),
                    'product' => $this->sanitizeCell($item->product?->name ?? 'N/A'),
                    'sku' => $this->sanitizeCell($item->product?->sku ?? ''),
                    'quantity' => $item->quantity,
                    'price' => $item->unit_price,
                    'total' => $item->total,
                    'payment_method' => $paymentLabel,
                };
                $sheet->setCellValue("{$col}{$row}", $value);
            }
            $row++;
        }
    }

    private function buildCashFlowReport($sheet, $startDate, $endDate, $fields)
    {
        $sheet->setTitle('Flujo de Caja');

        $headers = [];
        $fieldMap = [
            'session_date' => 'Fecha',
            'user' => 'Usuario',
            'start_cash' => 'Efectivo Inicial',
            'end_cash' => 'Efectivo Final',
            'cash_sales' => 'Ventas Efectivo',
            'card_sales' => 'Ventas Tarjeta',
            'transfer_sales' => 'Ventas Transferencia',
            'total_sales' => 'Total Ventas',
        ];

        $col = 'A';
        foreach ($fields as $f) {
            if (isset($fieldMap[$f])) {
                $sheet->setCellValue("{$col}1", $fieldMap[$f]);
                $headers[$f] = $col;
                $col++;
            }
        }

        $sessions = SaleSession::with('user')
            ->whereBetween('start_date', [$startDate, $endDate])
            ->orderBy('start_date', 'desc')
            ->lazy(500);

        $row = 2;
        foreach ($sessions as $session) {
            foreach ($headers as $field => $col) {
                $value = match ($field) {
                    'session_date' => $session->start_date?->format('Y-m-d H:i'),
                    'user' => $this->sanitizeCell($session->user?->name ?? 'N/A'),
                    'start_cash' => $session->start_cash,
                    'end_cash' => $session->end_cash ?? 'Sin cerrar',
                    'cash_sales' => $session->total_cash_sales,
                    'card_sales' => $session->total_card_sales,
                    'transfer_sales' => $session->total_transfer_sales,
                    'total_sales' => $session->total_sales,
                };
                $sheet->setCellValue("{$col}{$row}", $value);
            }
            $row++;
        }
    }

    private function buildInventoryReport($sheet, $fields)
    {
        $sheet->setTitle('Inventario');

        $headers = [];
        $fieldMap = [
            'name' => 'Nombre',
            'sku' => 'SKU',
            'brand' => 'Marca',
            'category' => 'Categoría',
            'price' => 'Precio',
            'stock' => 'Stock',
            'critical_stock' => 'Stock Crítico',
            'status' => 'Estado',
        ];

        $col = 'A';
        foreach ($fields as $f) {
            if (isset($fieldMap[$f])) {
                $sheet->setCellValue("{$col}1", $fieldMap[$f]);
                $headers[$f] = $col;
                $col++;
            }
        }

        $products = Product::orderBy('name')->lazy(500);

        $row = 2;
        foreach ($products as $product) {
            foreach ($headers as $field => $col) {
                $value = match ($field) {
                    'name' => $this->sanitizeCell($product->name),
                    'sku' => $this->sanitizeCell($product->sku ?? ''),
                    'brand' => $this->sanitizeCell($product->brand ?? ''),
                    'category' => $this->sanitizeCell($product->category ?? ''),
                    'price' => $product->price,
                    'stock' => $product->stock,
                    'critical_stock' => $product->critical_stock,
                    'status' => $product->stock <= $product->critical_stock ? 'CRITICO' : ($product->is_active ? 'Activo' : 'Inactivo'),
                };
                $sheet->setCellValue("{$col}{$row}", $value);
            }
            $row++;
        }
    }

    private function buildPurchasesReport($sheet, $startDate, $endDate, $fields)
    {
        $sheet->setTitle('Compras');

        $headers = [];
        $fieldMap = [
            'date' => 'Fecha',
            'supplier' => 'Proveedor',
            'invoice' => 'N° Factura',
            'type' => 'Tipo',
            'total' => 'Total',
            'items_count' => 'Cant. Items',
        ];

        $col = 'A';
        foreach ($fields as $f) {
            if (isset($fieldMap[$f])) {
                $sheet->setCellValue("{$col}1", $fieldMap[$f]);
                $headers[$f] = $col;
                $col++;
            }
        }

        $purchases = Purchase::with('supplier')
            ->withCount('items')
            ->whereBetween('purchase_date', [$startDate, $endDate])
            ->orderBy('purchase_date', 'desc')
            ->lazy(500);

        $types = ['frequent' => 'Proveedor Frecuente', 'external' => 'Compra Externa'];
        $row = 2;
        foreach ($purchases as $purchase) {
            foreach ($headers as $field => $col) {
                $value = match ($field) {
                    'date' => $purchase->purchase_date?->format('Y-m-d'),
                    'supplier' => $this->sanitizeCell($purchase->supplier?->name ?? 'Externo'),
                    'invoice' => $this->sanitizeCell($purchase->invoice_number ?? 'S/N'),
                    'type' => $types[$purchase->type] ?? $purchase->type,
                    'total' => $purchase->total,
                    'items_count' => $purchase->items_count,
                };
                $sheet->setCellValue("{$col}{$row}", $value);
            }
            $row++;
        }
    }
}
