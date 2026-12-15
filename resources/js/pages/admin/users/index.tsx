import { Head, router, usePage } from '@inertiajs/react';
import {
    Users,
    Search,
    Shield,
    ShieldAlert,
    Store,
    Plus,
    Pencil,
} from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { PaginationBar } from '@/components/pagination-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useIsMobile } from '@/hooks/use-mobile';
import AdminLayout from '@/layouts/AdminLayout';
import { cn } from '@/lib/utils';
import type { PaginatedData, User, Tenant } from '@/types';

interface UserWithTenant extends User {
    tenant?: Tenant;
}

interface Props {
    users: PaginatedData<UserWithTenant>;
    tenants: Tenant[];
    roles?: string[];
    filters?: { search?: string };
}

export default function UserIndex({
    users,
    tenants,
    roles = ['owner', 'manager', 'cashier', 'warehouse'],
    filters,
}: Props) {
    const { auth } = usePage<{ auth: { user: User } }>().props;
    const [search, setSearch] = useState(filters?.search ?? '');
    const [showForm, setShowForm] = useState(false);
    const [editingUser, setEditingUser] = useState<UserWithTenant | null>(null);
    const [confirmToggleUser, setConfirmToggleUser] =
        useState<UserWithTenant | null>(null);
    const [toggling, setToggling] = useState(false);
    const isInitialMount = useRef(true);
    const isMobile = useIsMobile();

    useEffect(() => {
        if (isInitialMount.current) {
            isInitialMount.current = false;

            return;
        }

        const timer = setTimeout(() => {
            router.get('/admin/users', search ? { search } : {}, {
                preserveState: true,
                replace: true,
                only: ['users', 'filters'],
            });
        }, 300);

        return () => clearTimeout(timer);
    }, [search]);

    const filteredUsers = users.data;

    const handleToggleAdmin = (user: UserWithTenant) => {
        if (toggling) {
            return;
        }

        setToggling(true);
        const action = user.is_super_admin ? 'demote' : 'promote';
        router.patch(
            `/admin/users/${user.id}/${action}`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => setConfirmToggleUser(null),
                onFinish: () => setToggling(false),
            },
        );
    };

    const openEdit = (user: UserWithTenant) => {
        setEditingUser(user);
        setShowForm(true);
    };

    return (
        <AdminLayout
            breadcrumbs={[{ title: 'Usuarios', href: '/admin/users' }]}
        >
            <Head title="Administración de Usuarios" />

            <div className="flex flex-col gap-6 p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-extrabold">
                            Administración de Usuarios
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            {users.total} usuarios registrados en total
                        </p>
                    </div>
                    <Button
                        onClick={() => {
                            setEditingUser(null);
                            setShowForm(true);
                        }}
                        className="glow-primary"
                    >
                        <Plus className="mr-1.5 h-4 w-4" />
                        Nuevo Usuario
                    </Button>
                </div>

                <div className="neo-focus relative flex-1 rounded-lg border border-border/50 bg-background">
                    <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar por nombre o email..."
                        type="search"
                        enterKeyHint="search"
                        className="h-10 w-full rounded-lg bg-transparent pr-4 pl-10 text-base outline-none sm:text-sm"
                    />
                </div>

                {/* Users Table & Mobile Cards (single DOM tree) */}
                <div className="overflow-hidden rounded-xl border border-border/50 bg-card shadow-sm">
                    {isMobile ? (
                        <div className="divide-y divide-border/30">
                            {filteredUsers.length === 0 ? (
                                <div className="py-12 text-center text-muted-foreground">
                                    <Users className="mx-auto mb-2 h-10 w-10 opacity-30" />
                                    <p className="text-sm">
                                        No se encontraron usuarios
                                    </p>
                                </div>
                            ) : (
                                filteredUsers.map((user) => (
                                    <div
                                        key={user.id}
                                        className="space-y-2.5 p-3.5"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0 flex-1">
                                                <p className="text-sm leading-tight font-semibold">
                                                    {user.name}
                                                </p>
                                                <p className="mt-0.5 text-xs break-all text-muted-foreground">
                                                    {user.email}
                                                </p>
                                            </div>
                                            {user.is_super_admin ? (
                                                <Badge className="shrink-0 border-primary/30 bg-primary/20 text-[10px] text-primary hover:bg-primary/30">
                                                    <Shield className="mr-1 h-3 w-3" />{' '}
                                                    Super Admin
                                                </Badge>
                                            ) : (
                                                <Badge
                                                    variant="outline"
                                                    className="shrink-0 text-[10px] text-muted-foreground"
                                                >
                                                    Usuario
                                                </Badge>
                                            )}
                                        </div>

                                        <div className="flex items-center justify-between pt-1">
                                            <div className="text-xs text-muted-foreground">
                                                {user.tenant ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <Store className="h-3.5 w-3.5" />
                                                        <span className="font-medium text-foreground">
                                                            {user.tenant.name}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <span className="italic">
                                                        Sin tienda
                                                    </span>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-1">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() =>
                                                        openEdit(user)
                                                    }
                                                    className="h-9 w-9 p-0 text-primary hover:bg-primary/10"
                                                    aria-label="Editar usuario"
                                                >
                                                    <Pencil className="h-4 w-4" />
                                                </Button>
                                                {auth.user.id !== user.id ? (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() =>
                                                            setConfirmToggleUser(
                                                                user,
                                                            )
                                                        }
                                                        className={cn(
                                                            'h-9 w-9 p-0',
                                                            user.is_super_admin
                                                                ? 'text-destructive hover:bg-destructive/10'
                                                                : 'text-primary hover:bg-primary/10',
                                                        )}
                                                        aria-label={
                                                            user.is_super_admin
                                                                ? 'Quitar Admin'
                                                                : 'Hacer Admin'
                                                        }
                                                    >
                                                        {user.is_super_admin ? (
                                                            <ShieldAlert className="h-4 w-4" />
                                                        ) : (
                                                            <Shield className="h-4 w-4" />
                                                        )}
                                                    </Button>
                                                ) : (
                                                    <span className="px-2 text-[10px] text-muted-foreground italic">
                                                        (Tú)
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead>
                                    <tr className="border-b border-border/50 bg-muted/50">
                                        <th className="px-6 py-3 font-semibold">
                                            Usuario
                                        </th>
                                        <th className="px-6 py-3 font-semibold">
                                            Tienda (Tenant)
                                        </th>
                                        <th className="px-6 py-3 text-center font-semibold">
                                            Estado Admin
                                        </th>
                                        <th className="px-6 py-3 text-center font-semibold">
                                            Acciones
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredUsers.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={4}
                                                className="py-16 text-center text-muted-foreground"
                                            >
                                                <Users className="mx-auto mb-3 h-12 w-12 opacity-30" />
                                                <p>
                                                    No se encontraron usuarios
                                                </p>
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredUsers.map((user) => (
                                            <tr
                                                key={user.id}
                                                className="border-b border-border/30 transition-colors hover:bg-muted/30"
                                            >
                                                <td className="px-6 py-4">
                                                    <div className="flex flex-col">
                                                        <span className="font-medium">
                                                            {user.name}
                                                        </span>
                                                        <span className="text-xs text-muted-foreground">
                                                            {user.email}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    {user.tenant ? (
                                                        <div className="flex items-center gap-2">
                                                            <Store className="h-3.5 w-3.5 text-muted-foreground" />
                                                            <span className="text-sm">
                                                                {
                                                                    user.tenant
                                                                        .name
                                                                }
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <span className="text-xs text-muted-foreground italic">
                                                            Sin tienda asignada
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4 text-center">
                                                    {user.is_super_admin ? (
                                                        <Badge className="border-primary/30 bg-primary/20 text-primary hover:bg-primary/30">
                                                            <Shield className="mr-1 h-3 w-3" />{' '}
                                                            Super Admin
                                                        </Badge>
                                                    ) : (
                                                        <Badge
                                                            variant="outline"
                                                            className="text-muted-foreground"
                                                        >
                                                            Usuario
                                                        </Badge>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center justify-center gap-1">
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() =>
                                                                openEdit(user)
                                                            }
                                                            className="text-primary hover:bg-primary/10"
                                                            aria-label="Editar usuario"
                                                        >
                                                            <Pencil className="h-4 w-4" />
                                                        </Button>
                                                        {auth.user.id !==
                                                        user.id ? (
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() =>
                                                                    setConfirmToggleUser(
                                                                        user,
                                                                    )
                                                                }
                                                                className={
                                                                    user.is_super_admin
                                                                        ? 'text-destructive hover:bg-destructive/10'
                                                                        : 'text-primary hover:bg-primary/10'
                                                                }
                                                                aria-label={
                                                                    user.is_super_admin
                                                                        ? 'Quitar Admin'
                                                                        : 'Hacer Admin'
                                                                }
                                                                title={
                                                                    user.is_super_admin
                                                                        ? 'Quitar Admin'
                                                                        : 'Hacer Admin'
                                                                }
                                                            >
                                                                {user.is_super_admin ? (
                                                                    <ShieldAlert className="h-4 w-4" />
                                                                ) : (
                                                                    <Shield className="h-4 w-4" />
                                                                )}
                                                            </Button>
                                                        ) : (
                                                            <span className="px-2 text-[10px] text-muted-foreground italic">
                                                                (Tú)
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <PaginationBar data={users} only={['users', 'filters']} />
                </div>
            </div>

            {showForm && (
                <UserFormDialog
                    key={editingUser?.id ?? 'new'}
                    open={showForm}
                    onClose={() => {
                        setShowForm(false);
                        setEditingUser(null);
                    }}
                    user={editingUser}
                    tenants={tenants}
                    roles={roles}
                />
            )}

            <Dialog
                open={!!confirmToggleUser}
                onOpenChange={() => setConfirmToggleUser(null)}
            >
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>
                            {confirmToggleUser?.is_super_admin
                                ? 'Quitar Super Admin'
                                : 'Promover a Super Admin'}
                        </DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-muted-foreground">
                        ¿Confirmas{' '}
                        {confirmToggleUser?.is_super_admin
                            ? 'revocar permisos de Super Admin a'
                            : 'promover a Super Admin a'}{' '}
                        <span className="font-semibold text-foreground">
                            {confirmToggleUser?.name}
                        </span>
                        ?
                    </p>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setConfirmToggleUser(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant={
                                confirmToggleUser?.is_super_admin
                                    ? 'destructive'
                                    : 'default'
                            }
                            disabled={toggling}
                            onClick={() =>
                                confirmToggleUser &&
                                handleToggleAdmin(confirmToggleUser)
                            }
                        >
                            {toggling ? 'Procesando...' : 'Confirmar'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </AdminLayout>
    );
}

const ROLE_LABELS: Record<string, string> = {
    owner: 'Dueño (Owner)',
    manager: 'Administrador (Manager)',
    cashier: 'Cajero (Cashier)',
    warehouse: 'Bodega (Warehouse)',
};

function UserFormDialog({
    open,
    onClose,
    user,
    tenants,
    roles,
}: {
    open: boolean;
    onClose: () => void;
    user: UserWithTenant | null;
    tenants: Tenant[];
    roles: string[];
}) {
    const [form, setForm] = useState(() => ({
        name: user?.name ?? '',
        email: user?.email ?? '',
        password: '',
        password_confirmation: '',
        tenant_id: user?.tenant_id?.toString() || 'none',
        role: (user?.role || 'cashier') as NonNullable<User['role']>,
        is_super_admin: user?.is_super_admin ?? false,
    }));
    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const handleSubmit = () => {
        setProcessing(true);
        const method = user ? 'put' : 'post';
        const url = user ? `/admin/users/${user.id}` : '/admin/users';

        const data = {
            ...form,
            tenant_id:
                form.tenant_id === 'none' ? null : parseInt(form.tenant_id),
        };

        router[method](url, data, {
            onSuccess: () => {
                onClose();
                setProcessing(false);
            },
            onError: (errs) => {
                setErrors(errs as Record<string, string>);
                setProcessing(false);
            },
            onFinish: () => setProcessing(false),
        });
    };

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Users className="h-5 w-5 text-primary" />
                        {user ? 'Editar Usuario' : 'Nuevo Usuario'}
                    </DialogTitle>
                </DialogHeader>

                <div className="grid gap-4 py-4">
                    <div className="grid gap-2">
                        <Label>Nombre</Label>
                        <Input
                            value={form.name}
                            onChange={(e) =>
                                setForm((prev) => ({
                                    ...prev,
                                    name: e.target.value,
                                }))
                            }
                        />
                        {errors.name && (
                            <p className="text-xs text-destructive">
                                {errors.name}
                            </p>
                        )}
                    </div>
                    <div className="grid gap-2">
                        <Label>Email</Label>
                        <Input
                            type="email"
                            value={form.email}
                            onChange={(e) =>
                                setForm((prev) => ({
                                    ...prev,
                                    email: e.target.value,
                                }))
                            }
                        />
                        {errors.email && (
                            <p className="text-xs text-destructive">
                                {errors.email}
                            </p>
                        )}
                    </div>

                    {!user && (
                        <>
                            <div className="grid gap-2">
                                <Label>Contraseña</Label>
                                <Input
                                    type="password"
                                    value={form.password}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            password: e.target.value,
                                        }))
                                    }
                                />
                                {errors.password && (
                                    <p className="text-xs text-destructive">
                                        {errors.password}
                                    </p>
                                )}
                            </div>
                            <div className="grid gap-2">
                                <Label>Confirmar Contraseña</Label>
                                <Input
                                    type="password"
                                    value={form.password_confirmation}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            password_confirmation:
                                                e.target.value,
                                        }))
                                    }
                                />
                            </div>
                        </>
                    )}

                    <div className="grid gap-2">
                        <Label>Tienda (Tenant)</Label>
                        <Select
                            value={form.tenant_id}
                            onValueChange={(v) =>
                                setForm((prev) => ({ ...prev, tenant_id: v }))
                            }
                        >
                            <SelectTrigger>
                                <SelectValue placeholder="Seleccionar tienda" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="none">
                                    Sin tienda (Global)
                                </SelectItem>
                                {tenants.map((t) => (
                                    <SelectItem
                                        key={t.id}
                                        value={t.id.toString()}
                                    >
                                        {t.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {errors.tenant_id && (
                            <p className="text-xs text-destructive">
                                {errors.tenant_id}
                            </p>
                        )}
                    </div>

                    <div className="grid gap-2">
                        <Label>Rol en la Tienda</Label>
                        <Select
                            value={form.role}
                            onValueChange={(v) =>
                                setForm((prev) => ({
                                    ...prev,
                                    role: v as NonNullable<User['role']>,
                                }))
                            }
                        >
                            <SelectTrigger>
                                <SelectValue placeholder="Seleccionar rol" />
                            </SelectTrigger>
                            <SelectContent>
                                {roles.map((r) => (
                                    <SelectItem key={r} value={r}>
                                        {ROLE_LABELS[r] ?? r}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {errors.role && (
                            <p className="text-xs text-destructive">
                                {errors.role}
                            </p>
                        )}
                    </div>

                    <div className="flex items-center gap-2 pt-2">
                        <Checkbox
                            id="is_super_admin"
                            checked={form.is_super_admin}
                            onCheckedChange={(v) =>
                                setForm((prev) => ({
                                    ...prev,
                                    is_super_admin: !!v,
                                }))
                            }
                        />
                        <Label
                            htmlFor="is_super_admin"
                            className="cursor-pointer"
                        >
                            Es Super Admin
                        </Label>
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleSubmit}
                        disabled={processing}
                        className="glow-primary"
                    >
                        {user ? 'Actualizar' : 'Crear Usuario'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
