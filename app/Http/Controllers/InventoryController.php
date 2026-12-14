<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\ProductHistory;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use PhpOffice\PhpSpreadsheet\IOFactory;

class InventoryController extends Controller
{
    public function index(Request $request)
    {
        $query = Product::query();

        if ($request->search) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('sku', 'like', "%{$search}%")
                  ->orWhere('brand', 'like', "%{$search}%")
                  ->orWhere('category', 'like', "%{$search}%");
            });
        }

        if ($request->category) {
            $query->where('category', $request->category);
        }

        $canViewCosts = $request->user()->hasRole('owner', 'manager');
        $products = $query->orderBy('name')->paginate(20)->withQueryString();

        if (! $canViewCosts) {
            $products->through(function (Product $product) {
                $product->makeHidden(['cost_price']);

                return $product;
            });
        }

        return Inertia::render('inventory/index', [
            'products' => $products,
            'categories' => Product::whereNotNull('category')
                ->distinct()
                ->pluck('category')
                ->sort()
                ->values(),
            'filters' => $request->only(['search', 'category']),
            'canViewCosts' => $canViewCosts,
        ]);
    }

    public function store(Request $request)
    {
        $tenantId = app('tenant')->id;

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'brand' => 'nullable|string|max:255',
            'model' => 'nullable|string|max:255',
            'category' => 'nullable|string|max:255',
            'description' => 'nullable|string',
            'price' => 'required|integer|min:0',
            'cost_price' => 'nullable|integer|min:0',
            'stock' => 'required|numeric|min:0',
            'critical_stock' => 'required|numeric|min:0',
            'unit_type' => 'nullable|in:unit,kg,lt',
            'sku' => [
                'nullable',
                'string',
                'max:255',
                Rule::unique('products', 'sku')->where('tenant_id', $tenantId),
            ],
            'image' => 'nullable|image|max:10240',
            'is_active' => 'boolean',
        ]);

        if (! $request->user()->hasRole('owner', 'manager')) {
            $validated['cost_price'] = 0;
        }

        if ($request->hasFile('image')) {
            $path = $request->file('image')->store('products', 'public');
            $validated['image'] = $path;
        }

        DB::transaction(function () use ($validated) {
            $product = Product::create($validated);

            ProductHistory::create([
                'product_id' => $product->id,
                'previous_stock' => 0,
                'quantity_change' => $product->stock,
                'stock' => $product->stock,
                'movement_type' => 'initial',
                'price' => $product->price,
                'details' => 'Producto creado con stock inicial de ' . $product->stock,
            ]);
        });

        return redirect()->back()->with('success', 'Producto creado exitosamente.');
    }

    public function update(Request $request, Product $product)
    {
        $tenantId = app('tenant')->id;

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'brand' => 'nullable|string|max:255',
            'model' => 'nullable|string|max:255',
            'category' => 'nullable|string|max:255',
            'description' => 'nullable|string',
            'price' => 'required|integer|min:0',
            'cost_price' => 'nullable|integer|min:0',
            'stock' => 'required|numeric|min:0',
            'critical_stock' => 'required|numeric|min:0',
            'unit_type' => 'nullable|in:unit,kg,lt',
            'sku' => [
                'nullable',
                'string',
                'max:255',
                Rule::unique('products', 'sku')
                    ->where('tenant_id', $tenantId)
                    ->ignore($product->id),
            ],
            'image' => 'nullable|image|max:10240',
            'remove_image' => 'nullable|boolean',
            'is_active' => 'boolean',
        ]);

        if (! $request->user()->hasRole('owner', 'manager')) {
            unset($validated['cost_price']);
        }

        if ($request->hasFile('image')) {
            if ($product->image && Storage::disk('public')->exists($product->image)) {
                Storage::disk('public')->delete($product->image);
            }
            $path = $request->file('image')->store('products', 'public');
            $validated['image'] = $path;
        } elseif ($request->boolean('remove_image')) {
            if ($product->image && Storage::disk('public')->exists($product->image)) {
                Storage::disk('public')->delete($product->image);
            }
            $validated['image'] = null;
        }

        DB::transaction(function () use ($product, $validated) {
            $lockedProduct = Product::whereKey($product->id)->lockForUpdate()->firstOrFail();
            $oldStock = (float) $lockedProduct->stock;
            $lockedProduct->update($validated);

            if (abs($oldStock - (float) $lockedProduct->stock) > 0.0001) {
                ProductHistory::create([
                    'product_id' => $lockedProduct->id,
                    'previous_stock' => $oldStock,
                    'quantity_change' => (float) $lockedProduct->stock - $oldStock,
                    'stock' => $lockedProduct->stock,
                    'movement_type' => 'adjustment',
                    'price' => $lockedProduct->price,
                    'details' => "Ajuste manual de stock: {$oldStock} → {$lockedProduct->stock}",
                ]);
            }
        });

        return redirect()->back()->with('success', 'Producto actualizado exitosamente.');
    }

    public function destroy(Product $product)
    {
        $product->delete();
        return redirect()->back()->with('success', 'Producto eliminado exitosamente.');
    }

    public function history(Product $product)
    {
        return response()->json(
            $product->history()->orderBy('created_at', 'desc')->get()
        );
    }

    public function importTemplate()
    {
        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Plantilla Productos');

        $headers = ['nombre', 'marca', 'modelo', 'categoria', 'descripcion', 'precio', 'stock', 'stock_critico', 'sku'];
        foreach ($headers as $i => $header) {
            $col = chr(65 + $i);
            $sheet->setCellValue("{$col}1", $header);
            $sheet->getColumnDimension($col)->setAutoSize(true);
            $sheet->getStyle("{$col}1")->getFont()->setBold(true);
        }

        // Add example row
        $example = ['Producto Ejemplo', 'Marca X', 'Modelo Y', 'Electrónica', 'Descripción del producto', 10000, 50, 5, 'SKU001'];
        foreach ($example as $i => $value) {
            $col = chr(65 + $i);
            $sheet->setCellValue("{$col}2", $value);
        }

        $filename = 'plantilla_productos.xlsx';
        $writer = new Xlsx($spreadsheet);

        return response()->streamDownload(function () use ($writer) {
            $writer->save('php://output');
        }, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ]);
    }

    public function import(Request $request)
    {
        $request->validate([
            'file' => 'required|file|mimes:xlsx,xls,csv|max:10240',
        ]);

        $spreadsheet = IOFactory::load($request->file('file')->getPathname());
        $rows = $spreadsheet->getActiveSheet()->toArray(null, true, true, true);

        $imported = 0;
        $errors = [];

        foreach ($rows as $index => $row) {
            if ($index === 1) continue; // Skip header

            $name = trim((string) ($row['A'] ?? ''));
            if (empty($name)) continue;

            $price = intval($row['F'] ?? 0);
            $stock = intval($row['G'] ?? 0);
            $criticalStock = intval($row['H'] ?? 1);
            $sku = isset($row['I']) && trim((string) $row['I']) !== '' ? trim((string) $row['I']) : null;

            if ($price < 0 || $stock < 0 || $criticalStock < 0) {
                $errors[] = "Fila {$index}: precio y stock deben ser mayores o iguales a 0";
                continue;
            }

            try {
                DB::transaction(function () use ($name, $row, $price, $stock, $criticalStock, $sku) {
                    if ($sku !== null && Product::where('sku', $sku)->exists()) {
                        throw new \RuntimeException('SKU duplicado');
                    }

                    $product = Product::create([
                        'name' => $name,
                        'brand' => $row['B'] ?? null,
                        'model' => $row['C'] ?? null,
                        'category' => $row['D'] ?? null,
                        'description' => $row['E'] ?? null,
                        'price' => $price,
                        'stock' => $stock,
                        'critical_stock' => $criticalStock,
                        'sku' => $sku,
                        'is_active' => true,
                    ]);

                    ProductHistory::create([
                        'product_id' => $product->id,
                        'previous_stock' => 0,
                        'quantity_change' => $product->stock,
                        'stock' => $product->stock,
                        'movement_type' => 'import',
                        'price' => $product->price,
                        'details' => 'Importación masiva desde Excel',
                    ]);
                });

                $imported++;
            } catch (\RuntimeException $e) {
                $errors[] = "Fila {$index}: {$e->getMessage()}";
            } catch (\Throwable $e) {
                Log::error('Error importando producto', ['row' => $index, 'exception' => $e]);
                $errors[] = "Fila {$index}: error de formato o datos inválidos";
            }
        }

        $message = "Se importaron {$imported} producto(s) exitosamente.";
        if (count($errors) > 0) {
            $message .= ' Errores: ' . implode('; ', array_slice($errors, 0, 5));
        }

        return redirect()->back()->with('success', $message);
    }
}
