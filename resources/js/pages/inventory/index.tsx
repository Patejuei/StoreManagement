import { Head, router, usePage } from '@inertiajs/react';
import {
    Package,
    Plus,
    Pencil,
    Trash2,
    History,
    Search,
    Download,
    Upload,
    AlertCircle,
    Loader2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { ImportDialog } from '@/features/inventory/components/ImportDialog';
import { ProductFormDialog } from '@/features/inventory/components/ProductFormDialog';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn, formatCLP } from '@/lib/utils';
import type {
    Product,
    PaginatedData,
    ProductHistory,
    SharedData,
} from '@/types';

interface Props {
    products: PaginatedData<Product>;
    categories: string[];
    filters: { search?: string; category?: string };
    canViewCosts?: boolean;
}

export default function Inventory({
    products,
    categories,
    filters,
    canViewCosts = false,
}: Props) {
    const { current_tenant, auth } = usePage<SharedData>().props;
    const tenantPrefix = current_tenant ? `/${current_tenant}` : '/default';
    const role = auth.user?.role;
    const canManageInventory =
        Boolean(auth.user?.is_super_admin) ||
        role === 'owner' ||
        role === 'manager' ||
        role === 'warehouse';

    const [search, setSearch] = useState(filters.search || '');
    const [showForm, setShowForm] = useState(false);
    const [editProduct, setEditProduct] = useState<Product | null>(null);
    const [showHistory, setShowHistory] = useState(false);
    const [historyData, setHistoryData] = useState<ProductHistory[]>([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyError, setHistoryError] = useState<string | null>(null);
    const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
    const [showImport, setShowImport] = useState(false);
    const [showDelete, setShowDelete] = useState<Product | null>(null);
    const [deleting, setDeleting] = useState(false);
    const isFirstRender = useRef(true);
    const historyAbortRef = useRef<AbortController | null>(null);
    const isMobile = useIsMobile();

    useEffect(() => {
        return () => {
            historyAbortRef.current?.abort();
        };
    }, []);

    // Debounced search (skip initial mount)
    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;

            return;
        }

        const t = setTimeout(() => {
            router.get(
                `${tenantPrefix}/inventory`,
                {
                    search: search || undefined,
                    category: filters.category || undefined,
                },
                {
                    preserveState: true,
                    replace: true,
                    preserveScroll: true,
                    only: ['products', 'filters'],
                },
            );
        }, 400);

        return () => clearTimeout(t);
    }, [search, tenantPrefix, filters.category]);

    const handleCategoryChange = (value: string) => {
        router.get(
            `${tenantPrefix}/inventory`,
            {
                search: search || undefined,
                category: value === 'all' ? undefined : value,
            },
            {
                preserveState: true,
                replace: true,
                only: ['products', 'filters'],
            },
        );
    };

    const openHistory = async (product: Product) => {
        historyAbortRef.current?.abort();
        const controller = new AbortController();
        historyAbortRef.current = controller;

        setHistoryProduct(product);
        setHistoryData([]);
        setHistoryError(null);
        setHistoryLoading(true);
        setShowHistory(true);

        try {
            const res = await fetch(
                `${tenantPrefix}/inventory/${product.id}/history`,
                {
                    signal: controller.signal,
                },
            );

            if (!res.ok) {
                throw new Error('Error al obtener el historial');
            }

            const json = (await res.json()) as ProductHistory[];

            if (!controller.signal.aborted) {
                setHistoryData(json);
            }
        } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError') {
                return;
            }

            setHistoryData([]);
            setHistoryError('No se pudo cargar el historial del producto.');
        } finally {
            if (!controller.signal.aborted) {
                setHistoryLoading(false);
            }
        }
    };

    const handleDelete = () => {
        if (!showDelete || deleting) {
            return;
        }

        setDeleting(true);
        router.delete(`${tenantPrefix}/inventory/${showDelete.id}`, {
            onSuccess: () => setShowDelete(null),
            onFinish: () => setDeleting(false),
        });
    };

    return (
        <>
            <Head title="Inventario" />

            <div className="flex flex-col gap-5 p-6">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-extrabold">Inventario</h1>
                        <p className="text-sm text-muted-foreground">
                            {products.total} productos registrados
                        </p>
                    </div>
                    {canManageInventory && (
                        <div className="flex flex-wrap gap-2">
                            <Button variant="outline" size="sm" asChild>
                                <a
                                    href={`${tenantPrefix}/inventory/template/download`}
                                >
                                    <Download className="mr-1.5 h-4 w-4" />
                                    Plantilla Excel
                                </a>
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setShowImport(true)}
                            >
                                <Upload className="mr-1.5 h-4 w-4" />
                                Carga Masiva
                            </Button>
                            <Button
                                size="sm"
                                onClick={() => {
                                    setEditProduct(null);
                                    setShowForm(true);
                                }}
                                className="glow-primary"
                            >
                                <Plus className="mr-1.5 h-4 w-4" />
                                Nuevo Producto
                            </Button>
                        </div>
                    )}
                </div>

                {/* Filters */}
                <div className="flex flex-wrap items-center gap-3">
                    <div className="neo-focus relative min-w-[250px] flex-1 rounded-lg border border-border/50 bg-background">
                        <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Buscar por nombre, SKU, marca..."
                            type="search"
                            enterKeyHint="search"
                            className="h-10 w-full rounded-lg bg-transparent pr-4 pl-10 text-base outline-none sm:text-sm"
                            id="inventory-search"
                        />
                    </div>
                    <Select
                        onValueChange={handleCategoryChange}
                        value={filters.category || 'all'}
                    >
                        <SelectTrigger className="w-[180px]">
                            <SelectValue placeholder="Categoría" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">
                                Todas las categorías
                            </SelectItem>
                            {categories.map((c) => (
                                <SelectItem key={c} value={c}>
                                    {c}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                {/* Products view: Table on desktop, Cards on mobile (single DOM tree) */}
                <div className="overflow-hidden rounded-xl border border-border/50 bg-card shadow-sm">
                    {isMobile ? (
                        <div className="divide-y divide-border/30">
                            {products.data.length === 0 ? (
                                <div className="py-12 text-center text-muted-foreground">
                                    <Package className="mx-auto mb-2 h-10 w-10 opacity-30" />
                                    <p className="text-sm">
                                        No se encontraron productos
                                    </p>
                                </div>
                            ) : (
                                products.data.map((product) => (
                                    <div
                                        key={product.id}
                                        className="space-y-2 p-3.5"
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/40 bg-muted/60">
                                                {product.image_url ||
                                                product.image ? (
                                                    <img
                                                        src={
                                                            product.image_url ||
                                                            `/storage/${product.image}`
                                                        }
                                                        alt={product.name}
                                                        loading="lazy"
                                                        decoding="async"
                                                        className="h-full w-full object-cover"
                                                        onError={(e) => {
                                                            (
                                                                e.currentTarget as HTMLElement
                                                            ).style.display =
                                                                'none';
                                                        }}
                                                    />
                                                ) : (
                                                    <Package className="h-5 w-5 text-muted-foreground/40" />
                                                )}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-sm leading-tight font-semibold">
                                                    {product.name}
                                                </p>
                                                <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                                                    {product.sku && (
                                                        <span className="font-mono">
                                                            {product.sku}
                                                        </span>
                                                    )}
                                                    {product.brand && (
                                                        <span>
                                                            · {product.brand}
                                                        </span>
                                                    )}
                                                    {product.category && (
                                                        <span>
                                                            · {product.category}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <Badge
                                                variant={
                                                    product.is_active
                                                        ? 'default'
                                                        : 'secondary'
                                                }
                                                className="shrink-0 text-[10px]"
                                            >
                                                {product.is_active
                                                    ? 'Activo'
                                                    : 'Inactivo'}
                                            </Badge>
                                        </div>

                                        <div className="flex items-center justify-between pt-1">
                                            <div>
                                                <span className="text-base font-bold text-primary">
                                                    {formatCLP(product.price)}
                                                </span>
                                                <span
                                                    className="ml-2.5 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold"
                                                    style={{
                                                        backgroundColor:
                                                            product.stock <=
                                                            product.critical_stock
                                                                ? 'rgba(239, 68, 68, 0.1)'
                                                                : 'rgba(34, 197, 94, 0.1)',
                                                        color:
                                                            product.stock <=
                                                            product.critical_stock
                                                                ? '#ef4444'
                                                                : '#22c55e',
                                                    }}
                                                >
                                                    Stock: {product.stock}
                                                </span>
                                            </div>

                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        openHistory(product)
                                                    }
                                                    aria-label="Ver historial de movimientos"
                                                    className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
                                                >
                                                    <History className="h-4 w-4" />
                                                </button>
                                                {canManageInventory && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setEditProduct(
                                                                    product,
                                                                );
                                                                setShowForm(
                                                                    true,
                                                                );
                                                            }}
                                                            aria-label="Editar producto"
                                                            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-primary/10 hover:text-primary"
                                                        >
                                                            <Pencil className="h-4 w-4" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setShowDelete(
                                                                    product,
                                                                )
                                                            }
                                                            aria-label="Eliminar producto"
                                                            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-border/50 bg-muted/50">
                                        <th className="px-4 py-3 text-left font-semibold">
                                            SKU
                                        </th>
                                        <th className="px-4 py-3 text-left font-semibold">
                                            Producto
                                        </th>
                                        <th className="px-4 py-3 text-left font-semibold">
                                            Marca
                                        </th>
                                        <th className="px-4 py-3 text-left font-semibold">
                                            Categoría
                                        </th>
                                        <th className="px-4 py-3 text-right font-semibold">
                                            Precio
                                        </th>
                                        <th className="px-4 py-3 text-center font-semibold">
                                            Stock
                                        </th>
                                        <th className="px-4 py-3 text-center font-semibold">
                                            Estado
                                        </th>
                                        <th className="px-4 py-3 text-center font-semibold">
                                            Acciones
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {products.data.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={8}
                                                className="py-16 text-center text-muted-foreground"
                                            >
                                                <Package className="mx-auto mb-3 h-12 w-12 opacity-30" />
                                                <p>
                                                    No se encontraron productos
                                                </p>
                                            </td>
                                        </tr>
                                    ) : (
                                        products.data.map((product) => (
                                            <tr
                                                key={product.id}
                                                className="border-b border-border/30 transition-colors hover:bg-muted/30"
                                            >
                                                <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                                    {product.sku || '—'}
                                                </td>
                                                <td className="px-4 py-3 font-medium">
                                                    <div className="flex items-center gap-3">
                                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/40 bg-muted/60">
                                                            {product.image_url ||
                                                            product.image ? (
                                                                <img
                                                                    src={
                                                                        product.image_url ||
                                                                        `/storage/${product.image}`
                                                                    }
                                                                    alt={
                                                                        product.name
                                                                    }
                                                                    loading="lazy"
                                                                    decoding="async"
                                                                    className="h-full w-full object-cover"
                                                                    onError={(
                                                                        e,
                                                                    ) => {
                                                                        (
                                                                            e.currentTarget as HTMLElement
                                                                        ).style.display =
                                                                            'none';
                                                                    }}
                                                                />
                                                            ) : (
                                                                <Package className="h-4 w-4 text-muted-foreground/40" />
                                                            )}
                                                        </div>
                                                        <div>
                                                            <p className="leading-tight font-semibold">
                                                                {product.name}
                                                            </p>
                                                            {product.model && (
                                                                <p className="text-xs text-muted-foreground">
                                                                    {
                                                                        product.model
                                                                    }
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-muted-foreground">
                                                    {product.brand || '—'}
                                                </td>
                                                <td className="px-4 py-3 text-muted-foreground">
                                                    {product.category || '—'}
                                                </td>
                                                <td className="px-4 py-3 text-right font-bold text-primary">
                                                    {formatCLP(product.price)}
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    <span
                                                        className={cn(
                                                            'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold',
                                                            product.stock <=
                                                                product.critical_stock
                                                                ? 'bg-red-500/10 text-red-500'
                                                                : product.stock <=
                                                                    product.critical_stock *
                                                                        3
                                                                  ? 'bg-amber-500/10 text-amber-500'
                                                                  : 'bg-green-500/10 text-green-500',
                                                        )}
                                                    >
                                                        {product.stock}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    <Badge
                                                        variant={
                                                            product.is_active
                                                                ? 'default'
                                                                : 'secondary'
                                                        }
                                                        className="text-[10px]"
                                                    >
                                                        {product.is_active
                                                            ? 'Activo'
                                                            : 'Inactivo'}
                                                    </Badge>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center justify-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openHistory(
                                                                    product,
                                                                )
                                                            }
                                                            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                                            aria-label="Historial"
                                                            title="Historial"
                                                        >
                                                            <History className="h-4 w-4" />
                                                        </button>
                                                        {canManageInventory && (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setEditProduct(
                                                                            product,
                                                                        );
                                                                        setShowForm(
                                                                            true,
                                                                        );
                                                                    }}
                                                                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                                                                    aria-label="Editar"
                                                                    title="Editar"
                                                                >
                                                                    <Pencil className="h-4 w-4" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setShowDelete(
                                                                            product,
                                                                        )
                                                                    }
                                                                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                                                                    aria-label="Eliminar"
                                                                    title="Eliminar"
                                                                >
                                                                    <Trash2 className="h-4 w-4" />
                                                                </button>
                                                            </>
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

                    {/* Pagination */}
                    {products.last_page > 1 && (
                        <div className="flex flex-col gap-2.5 border-t border-border/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs text-muted-foreground">
                                Mostrando {products.from}–{products.to} de{' '}
                                {products.total}
                            </p>
                            <div className="flex flex-wrap gap-1">
                                {products.links.map((link, i) => (
                                    <button
                                        key={i}
                                        onClick={() =>
                                            link.url &&
                                            router.get(
                                                link.url,
                                                {},
                                                { preserveState: true },
                                            )
                                        }
                                        disabled={!link.url}
                                        className={cn(
                                            'min-h-9 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                                            link.active
                                                ? 'bg-primary font-bold text-primary-foreground'
                                                : link.url
                                                  ? 'hover:bg-muted'
                                                  : 'opacity-40',
                                        )}
                                        dangerouslySetInnerHTML={{
                                            __html: link.label,
                                        }}
                                    />
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* ═══════ PRODUCT FORM DIALOG ═══════ */}
            <ProductFormDialog
                open={showForm}
                onClose={() => {
                    setShowForm(false);
                    setEditProduct(null);
                }}
                product={editProduct}
                tenantPrefix={tenantPrefix}
                canViewCosts={canViewCosts}
            />

            {/* ═══════ HISTORY DIALOG ═══════ */}
            <Dialog
                open={showHistory}
                onOpenChange={() => setShowHistory(false)}
            >
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <History className="h-5 w-5 text-primary" />
                            Historial — {historyProduct?.name}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="max-h-[60dvh] overflow-y-auto">
                        {historyLoading ? (
                            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Cargando historial...
                            </div>
                        ) : historyError ? (
                            <p className="py-8 text-center text-sm text-destructive">
                                {historyError}
                            </p>
                        ) : historyData.length === 0 ? (
                            <p className="py-8 text-center text-muted-foreground">
                                Sin movimientos registrados
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {historyData.map((h) => (
                                    <div
                                        key={h.id}
                                        className="flex items-start gap-3 rounded-lg bg-muted/40 p-3"
                                    >
                                        <div
                                            className={cn(
                                                'mt-0.5 rounded-full p-1.5',
                                                h.movement_type === 'sale'
                                                    ? 'bg-red-500/10 text-red-500'
                                                    : h.movement_type ===
                                                        'purchase'
                                                      ? 'bg-green-500/10 text-green-500'
                                                      : 'bg-blue-500/10 text-blue-500',
                                            )}
                                        >
                                            <Package className="h-3.5 w-3.5" />
                                        </div>
                                        <div className="flex-1">
                                            <p className="text-sm font-medium">
                                                {h.details}
                                            </p>
                                            <p className="text-xs text-muted-foreground">
                                                Stock: {h.stock} ·{' '}
                                                {formatCLP(h.price)} ·{' '}
                                                {new Date(
                                                    h.created_at,
                                                ).toLocaleString('es-CL')}
                                            </p>
                                        </div>
                                        <Badge
                                            variant="outline"
                                            className="text-[10px] capitalize"
                                        >
                                            {h.movement_type}
                                        </Badge>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </DialogContent>
            </Dialog>

            {/* ═══════ IMPORT DIALOG ═══════ */}
            <ImportDialog
                open={showImport}
                onClose={() => setShowImport(false)}
                tenantPrefix={tenantPrefix}
            />

            {/* ═══════ DELETE DIALOG ═══════ */}
            <Dialog
                open={!!showDelete}
                onOpenChange={() => setShowDelete(null)}
            >
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-destructive">
                            <AlertCircle className="h-5 w-5" />
                            Eliminar Producto
                        </DialogTitle>
                        <DialogDescription>
                            ¿Estás seguro de eliminar{' '}
                            <span className="font-bold">
                                {showDelete?.name}
                            </span>
                            ? Esta acción no se puede deshacer.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setShowDelete(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            variant="destructive"
                            disabled={deleting}
                            onClick={handleDelete}
                        >
                            {deleting ? 'Eliminando...' : 'Eliminar'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

Inventory.layout = {
    breadcrumbs: [{ title: 'Inventario', href: '/inventory' }],
};
