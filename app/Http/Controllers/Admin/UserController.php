<?php

namespace App\Http\Controllers\Admin;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules;
use Inertia\Inertia;

class UserController extends Controller
{
    public function index(Request $request)
    {
        $search = trim((string) $request->query('search', ''));
        $query = User::withoutGlobalScopes()->with('tenant:id,name,slug')->orderBy('name');

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        return Inertia::render('admin/users/index', [
            'users' => $query->paginate(25)->withQueryString(),
            'tenants' => Tenant::orderBy('name')->get(['id', 'name', 'slug']),
            'roles' => UserRole::values(),
            'filters' => ['search' => $search],
        ]);
    }

    public function store(Request $request)
    {
        $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|string|lowercase|email|max:255|unique:'.User::class,
            'password' => ['required', 'confirmed', Rules\Password::defaults()],
            'tenant_id' => [
                Rule::requiredIf(!$request->boolean('is_super_admin')),
                'nullable',
                'exists:tenants,id',
            ],
            'is_super_admin' => 'boolean',
            'role' => ['nullable', Rule::in(UserRole::values())],
        ]);

        $user = new User([
            'name' => $request->name,
            'email' => $request->email,
            'password' => Hash::make($request->password),
        ]);
        $user->tenant_id = $request->tenant_id;
        $user->is_super_admin = $request->boolean('is_super_admin');
        $user->role = $request->input('role', UserRole::Cashier->value);
        $user->save();

        return redirect()->route('admin.users.index')->with('success', 'Usuario creado con éxito');
    }

    public function update(Request $request, User $user)
    {
        $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|string|lowercase|email|max:255|unique:users,email,' . $user->id,
            'tenant_id' => [
                Rule::requiredIf(!$request->boolean('is_super_admin')),
                'nullable',
                'exists:tenants,id',
            ],
            'is_super_admin' => 'boolean',
            'role' => ['nullable', Rule::in(UserRole::values())],
        ]);

        $willBeSuperAdmin = $request->boolean('is_super_admin');
        if ((int) auth()->id() === (int) $user->id && ! $willBeSuperAdmin) {
            return redirect()->route('admin.users.index')->with('error', 'No puedes quitarte el rol de Super Admin a ti mismo.');
        }

        $user->fill([
            'name' => $request->name,
            'email' => $request->email,
        ]);
        $user->tenant_id = $request->tenant_id;
        $user->is_super_admin = $willBeSuperAdmin;
        if ($request->filled('role')) {
            $user->role = $request->input('role');
        }
        $user->save();

        return redirect()->route('admin.users.index')->with('success', 'Usuario actualizado con éxito');
    }

    public function promote(User $user)
    {
        $user->is_super_admin = true;
        $user->save();

        return redirect()->route('admin.users.index')->with('success', 'Usuario promovido a Super Admin');
    }

    public function demote(User $user)
    {
        if ((int) auth()->id() === (int) $user->id) {
            return redirect()->route('admin.users.index')->with('error', 'No puedes quitarte el rol de Super Admin a ti mismo.');
        }

        $user->is_super_admin = false;
        $user->save();

        return redirect()->route('admin.users.index')->with('success', 'Usuario degradado de Super Admin');
    }
}
