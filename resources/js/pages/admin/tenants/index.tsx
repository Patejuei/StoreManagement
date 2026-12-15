import { Head, router } from '@inertiajs/react';
import { Store, Plus, Search, Pencil } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { PaginationBar } from '@/components/pagination-bar';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useIsMobile } from '@/hooks/use-mobile';
import AdminLayout from '@/layouts/AdminLayout';
import type { PaginatedData, Tenant } from '@/types';

interface Props {
    tenants: PaginatedData<Tenant>;
    filters?: { search?: string };
}

export default function TenantIndex({ tenants, filters }: Props) {
    const [search, setSearch] = useState(filters?.search ?? '');
    const [showForm, setShowForm] = useState(false);
    const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);
    const isInitialMount = useRef(true);
    const isMobile = useIsMobile();

    useEffect(() => {
        if (isInitialMount.current) {
            isInitialMount.current = false;

            return;
        }

        const timer = setTimeout(() => {
            router.get('/admin/tenants', search ? { search } : {}, {
                preserveState: true,
                replace: true,
                only: ['tenants', 'filters'],
            });
        }, 300);

        return () => clearTimeout(timer);
    }, [search]);

    const filteredTenants = tenants.data;

    const openEdit = (tenant: Tenant) => {
        setEditingTenant(tenant);
        setShowForm(true);
    };

    return (
        <AdminLayout
            breadcrumbs={[{ title: 'Tiendas', href: '/admin/tenants' }]}
        >
            <Head title="Administración de Tiendas" />

            <div className="flex flex-col gap-6 p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-extrabold">
                            Administración de Tiendas
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            {tenants.total} tiendas en el sistema
                        </p>
                    </div>
                    <Button
                        onClick={() => {
                            setEditingTenant(null);
                            setShowForm(true);
                        }}
                        className="glow-primary"
                    >
                        <Plus className="mr-1.5 h-4 w-4" />
                        Nueva Tienda
                    </Button>
                </div>

                <div className="neo-focus relative flex-1 rounded-lg border border-border/50 bg-background">
                    <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar por nombre o slug..."
                        type="search"
                        enterKeyHint="search"
                        className="h-10 w-full rounded-lg bg-transparent pr-4 pl-10 text-base outline-none sm:text-sm"
                    />
                </div>

                {/* Tenants Table & Mobile Cards (single DOM tree) */}
                <div className="overflow-hidden rounded-xl border border-border/50 bg-card shadow-sm">
                    {isMobile ? (
                        <div className="divide-y divide-border/30">
                            {filteredTenants.length === 0 ? (
                                <div className="py-12 text-center text-muted-foreground">
                                    <Store className="mx-auto mb-2 h-10 w-10 opacity-30" />
                                    <p className="text-sm">
                                        No se encontraron tiendas
                                    </p>
                                </div>
                            ) : (
                                filteredTenants.map((tenant) => (
                                    <div
                                        key={tenant.id}
                                        className="space-y-2.5 p-3.5"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0 flex-1">
                                                <p className="text-sm leading-tight font-semibold">
                                                    {tenant.name}
                                                </p>
                                                <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                                                    /{tenant.slug}
                                                </p>
                                            </div>
                                            <span className="rounded bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                                                ID #{tenant.id}
                                            </span>
                                        </div>

                                        <div className="flex items-center justify-end gap-2 pt-1">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => openEdit(tenant)}
                                                className="h-9 px-3 text-primary hover:bg-primary/10"
                                                aria-label="Editar tienda"
                                            >
                                                <Pencil className="mr-1.5 h-4 w-4" />
                                                Editar
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                asChild
                                                className="h-9 px-3"
                                            >
                                                <a
                                                    href={`/${tenant.slug}/dashboard`}
                                                >
                                                    Ver Panel
                                                </a>
                                            </Button>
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
                                            ID
                                        </th>
                                        <th className="px-6 py-3 font-semibold">
                                            Nombre
                                        </th>
                                        <th className="px-6 py-3 font-semibold">
                                            Slug
                                        </th>
                                        <th className="px-6 py-3 text-center font-semibold">
                                            Acciones
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredTenants.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={4}
                                                className="py-16 text-center text-muted-foreground"
                                            >
                                                <Store className="mx-auto mb-3 h-12 w-12 opacity-30" />
                                                <p>No se encontraron tiendas</p>
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredTenants.map((tenant) => (
                                            <tr
                                                key={tenant.id}
                                                className="border-b border-border/30 transition-colors hover:bg-muted/30"
                                            >
                                                <td className="px-6 py-4 font-mono text-xs text-muted-foreground">
                                                    {tenant.id}
                                                </td>
                                                <td className="px-6 py-4 font-medium">
                                                    {tenant.name}
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs">
                                                        {tenant.slug}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center justify-center gap-2">
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() =>
                                                                openEdit(tenant)
                                                            }
                                                            className="text-primary hover:bg-primary/10"
                                                            aria-label="Editar tienda"
                                                        >
                                                            <Pencil className="h-4 w-4" />
                                                        </Button>
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            asChild
                                                        >
                                                            <a
                                                                href={`/${tenant.slug}/dashboard`}
                                                            >
                                                                Ver Panel
                                                            </a>
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <PaginationBar
                        data={tenants}
                        only={['tenants', 'filters']}
                    />
                </div>
            </div>

            {showForm && (
                <TenantFormDialog
                    key={editingTenant?.id ?? 'new'}
                    open={showForm}
                    onClose={() => {
                        setShowForm(false);
                        setEditingTenant(null);
                    }}
                    tenant={editingTenant}
                />
            )}
        </AdminLayout>
    );
}

function TenantFormDialog({
    open,
    onClose,
    tenant,
}: {
    open: boolean;
    onClose: () => void;
    tenant: Tenant | null;
}) {
    const [form, setForm] = useState(() => ({
        name: tenant?.name ?? '',
        slug: tenant?.slug ?? '',
    }));
    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const handleSubmit = () => {
        setProcessing(true);
        const method = tenant ? 'put' : 'post';
        const url = tenant ? `/admin/tenants/${tenant.id}` : '/admin/tenants';

        router[method](url, form, {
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
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Store className="h-5 w-5 text-primary" />
                        {tenant ? 'Editar Tienda' : 'Nueva Tienda'}
                    </DialogTitle>
                </DialogHeader>

                <div className="grid gap-4 py-4">
                    <div className="grid gap-2">
                        <Label>Nombre de la Tienda</Label>
                        <Input
                            value={form.name}
                            onChange={(e) => {
                                const name = e.target.value;
                                const toSlug = (v: string) =>
                                    v
                                        .toLowerCase()
                                        .trim()
                                        .replace(/\s+/g, '-')
                                        .replace(/[^\w-]+/g, '');
                                setForm((prev) => ({
                                    ...prev,
                                    name,
                                    slug:
                                        !tenant &&
                                        (prev.slug === '' ||
                                            prev.slug === toSlug(prev.name))
                                            ? toSlug(name)
                                            : prev.slug,
                                }));
                            }}
                        />
                        {errors.name && (
                            <p className="text-xs text-destructive">
                                {errors.name}
                            </p>
                        )}
                    </div>
                    <div className="grid gap-2">
                        <Label>Slug (URL)</Label>
                        <Input
                            value={form.slug}
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            onChange={(e) =>
                                setForm((prev) => ({
                                    ...prev,
                                    slug: e.target.value,
                                }))
                            }
                        />
                        {errors.slug && (
                            <p className="text-xs text-destructive">
                                {errors.slug}
                            </p>
                        )}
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
                        {tenant ? 'Guardar Cambios' : 'Crear Tienda'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
