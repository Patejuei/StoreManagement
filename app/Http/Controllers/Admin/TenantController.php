<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Tenant;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class TenantController extends Controller
{
    private const RESERVED_SLUGS = [
        'admin',
        'login',
        'logout',
        'register',
        'settings',
        'dashboard',
        'password',
        'two-factor',
        'up',
    ];

    public function index(Request $request)
    {
        $search = trim((string) $request->query('search', ''));
        $query = Tenant::orderBy('name');

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('slug', 'like', "%{$search}%");
            });
        }

        return Inertia::render('admin/tenants/index', [
            'tenants' => $query->paginate(25)->withQueryString(),
            'filters' => ['search' => $search],
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'slug' => [
                'required',
                'string',
                'max:255',
                'alpha_dash',
                Rule::notIn(self::RESERVED_SLUGS),
                Rule::unique('tenants', 'slug'),
            ],
        ]);

        Tenant::create($validated);

        return redirect()->route('admin.tenants.index')->with('success', 'Tienda creada con éxito');
    }

    public function update(Request $request, Tenant $tenant)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'slug' => [
                'required',
                'string',
                'max:255',
                'alpha_dash',
                Rule::notIn(self::RESERVED_SLUGS),
                Rule::unique('tenants', 'slug')->ignore($tenant->id),
            ],
        ]);

        $tenant->update($validated);

        return redirect()->route('admin.tenants.index')->with('success', 'Tienda actualizada con éxito');
    }
}
