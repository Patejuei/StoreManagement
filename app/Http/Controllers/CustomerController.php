<?php

namespace App\Http\Controllers;

use App\Models\CashMovement;
use App\Models\Customer;
use App\Models\CustomerPayment;
use App\Models\SaleSession;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class CustomerController extends Controller
{
    public function index(Request $request)
    {
        $search = trim((string) $request->query('search', ''));
        $query = Customer::with(['payments' => fn ($q) => $q->orderByDesc('id')->limit(5)])
            ->orderBy('name');

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('rut', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%");
            });
        }

        return Inertia::render('customers/index', [
            'customers' => $query->paginate(25)->withQueryString(),
            'filters' => ['search' => $search],
        ]);
    }

    public function store(Request $request)
    {
        $canManageCreditLimit = $request->user()->hasRole('owner', 'manager');

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'rut' => 'nullable|string|max:20',
            'phone' => 'nullable|string|max:30',
            'email' => 'nullable|email|max:255',
            'credit_limit' => [$canManageCreditLimit ? 'required' : 'nullable', 'integer', 'min:0'],
        ]);

        if (! $canManageCreditLimit) {
            $validated['credit_limit'] = 0;
        }

        Customer::create([
            ...$validated,
            'balance' => 0,
            'is_active' => true,
        ]);

        return redirect()->back()->with('success', 'Cliente registrado exitosamente.');
    }

    public function update(Request $request, Customer $customer)
    {
        $canManageCreditLimit = $request->user()->hasRole('owner', 'manager');

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'rut' => 'nullable|string|max:20',
            'phone' => 'nullable|string|max:30',
            'email' => 'nullable|email|max:255',
            'credit_limit' => [$canManageCreditLimit ? 'required' : 'nullable', 'integer', 'min:0'],
            'is_active' => 'boolean',
        ]);

        if (! $canManageCreditLimit) {
            unset($validated['credit_limit']);
        }

        $customer->update($validated);

        return redirect()->back()->with('success', 'Cliente actualizado exitosamente.');
    }

    public function destroy(Customer $customer)
    {
        $deleted = DB::transaction(function () use ($customer) {
            $locked = Customer::whereKey($customer->id)->lockForUpdate()->firstOrFail();

            if ((int) $locked->balance > 0) {
                return false;
            }

            $locked->delete();

            return true;
        });

        if (! $deleted) {
            return redirect()->back()->with('error', 'No puedes eliminar un cliente con saldo pendiente.');
        }

        return redirect()->back()->with('success', 'Cliente eliminado exitosamente.');
    }

    public function addPayment(Request $request, Customer $customer)
    {
        $validated = $request->validate([
            'amount' => 'required|integer|min:1',
            'payment_method' => 'required|in:cash,card,transfer',
            'notes' => 'nullable|string|max:255',
        ]);

        DB::transaction(function () use ($customer, $validated) {
            $locked = Customer::whereKey($customer->id)->lockForUpdate()->firstOrFail();

            if ($validated['amount'] > $locked->balance) {
                throw ValidationException::withMessages([
                    'amount' => "El abono no puede superar la deuda actual (\${$locked->balance}).",
                ]);
            }

            $activeSession = SaleSession::where('user_id', auth()->id())
                ->whereNull('end_date')
                ->lockForUpdate()
                ->first();

            CustomerPayment::create([
                'customer_id' => $locked->id,
                'session_id' => $activeSession?->id,
                'user_id' => auth()->id(),
                'amount' => $validated['amount'],
                'payment_method' => $validated['payment_method'],
                'notes' => $validated['notes'] ?? null,
            ]);

            $locked->decrement('balance', $validated['amount']);

            if ($activeSession && $validated['payment_method'] === 'cash') {
                CashMovement::create([
                    'session_id' => $activeSession->id,
                    'user_id' => auth()->id(),
                    'type' => 'in',
                    'amount' => $validated['amount'],
                    'reason' => "Abono fiado: {$locked->name}",
                ]);
            }
        });

        return redirect()->back()->with('success', 'Abono registrado exitosamente.');
    }
}
