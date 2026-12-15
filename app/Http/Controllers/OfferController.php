<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\ProductSale;
use App\Models\ProductSaleRule;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class OfferController extends Controller
{
    public function index()
    {
        return Inertia::render('offers/index', [
            'offers' => ProductSale::with('rules.product:id,name,sku')
                ->orderBy('priority', 'desc')
                ->orderBy('created_at', 'desc')
                ->paginate(20)
                ->withQueryString(),
            'products' => Product::where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'sku', 'price', 'unit_type']),
        ]);
    }

    public function store(Request $request)
    {
        $validated = $this->validateOffer($request);

        DB::transaction(function () use ($validated) {
            $offer = ProductSale::create([
                'name' => $validated['name'],
                'start_date' => $validated['start_date'],
                'end_date' => $validated['end_date'] ?? null,
                'priority' => $validated['priority'],
                'is_active' => $validated['is_active'] ?? true,
            ]);

            foreach ($validated['rules'] as $rule) {
                ProductSaleRule::create([
                    'product_on_sale_id' => $offer->id,
                    'product_id' => $rule['product_id'],
                    'offer_type' => $rule['offer_type'],
                    'minimal_quantity' => $rule['minimal_quantity'],
                    'discount_value' => $rule['discount_value'],
                ]);
            }
        });

        return redirect()->back()->with('success', 'Oferta creada exitosamente.');
    }

    public function update(Request $request, $id)
    {
        $validated = $this->validateOffer($request);
        $offer = ProductSale::findOrFail($id);

        DB::transaction(function () use ($offer, $validated) {
            $offer->update([
                'name' => $validated['name'],
                'start_date' => $validated['start_date'],
                'end_date' => $validated['end_date'] ?? null,
                'priority' => $validated['priority'],
                'is_active' => $validated['is_active'] ?? true,
            ]);

            $offer->rules()->delete();

            foreach ($validated['rules'] as $rule) {
                ProductSaleRule::create([
                    'product_on_sale_id' => $offer->id,
                    'product_id' => $rule['product_id'],
                    'offer_type' => $rule['offer_type'],
                    'minimal_quantity' => $rule['minimal_quantity'],
                    'discount_value' => $rule['discount_value'],
                ]);
            }
        });

        return redirect()->back()->with('success', 'Oferta actualizada exitosamente.');
    }

    public function destroy($id)
    {
        $offer = ProductSale::findOrFail($id);

        DB::transaction(function () use ($offer) {
            $offer->rules()->delete();
            $offer->delete();
        });

        return redirect()->back()->with('success', 'Oferta eliminada exitosamente.');
    }

    private function validateOffer(Request $request): array
    {
        $tenantId = app('tenant')->id;

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'start_date' => 'required|date',
            'end_date' => 'nullable|date|after_or_equal:start_date',
            'priority' => 'required|integer|min:0',
            'is_active' => 'boolean',
            'rules' => 'required|array|min:1',
            'rules.*.product_id' => [
                'required',
                Rule::exists('products', 'id')->where('tenant_id', $tenantId)->whereNull('deleted_at'),
            ],
            'rules.*.offer_type' => 'required|in:percentage,fixed',
            'rules.*.minimal_quantity' => 'required|numeric|min:0.001',
            'rules.*.discount_value' => 'required|numeric|min:0',
        ]);

        foreach ($validated['rules'] as $idx => $rule) {
            if ($rule['offer_type'] === 'percentage' && (float) $rule['discount_value'] > 100) {
                throw ValidationException::withMessages([
                    "rules.{$idx}.discount_value" => 'El descuento porcentual no puede superar el 100%.',
                ]);
            }
        }

        return $validated;
    }

    public function toggleActive($id)
    {
        $offer = ProductSale::findOrFail($id);
        $offer->update(['is_active' => ! $offer->is_active]);

        $status = $offer->is_active ? 'activada' : 'desactivada';

        return redirect()->back()->with('success', "Oferta {$status} exitosamente.");
    }
}
