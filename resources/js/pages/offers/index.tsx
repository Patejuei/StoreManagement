import { Head, router, usePage } from '@inertiajs/react';
import {
    Tags,
    Plus,
    Pencil,
    Trash2,
    Power,
    AlertCircle,
    Package,
    Clock,
    Zap,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { PaginationBar } from '@/components/pagination-bar';
import { ProductCombobox } from '@/components/product-combobox';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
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
import { Separator } from '@/components/ui/separator';
import { cn, formatCLP } from '@/lib/utils';
import type { PaginatedData, Product, ProductSale } from '@/types';

interface Props {
    offers: PaginatedData<ProductSale>;
    products: Product[];
}

interface RuleForm {
    rowKey: string;
    product_id: number;
    offer_type: 'percentage' | 'fixed';
    minimal_quantity: number;
    discount_value: number;
    [key: string]: string | number;
}

export default function Offers({ offers, products }: Props) {
    const { current_tenant } = usePage<{ current_tenant?: string }>().props;
    const tenantPrefix = current_tenant ? `/${current_tenant}` : '/default';
    const [showForm, setShowForm] = useState(false);
    const [editOffer, setEditOffer] = useState<ProductSale | null>(null);
    const [showDelete, setShowDelete] = useState<ProductSale | null>(null);
    const [mutatingId, setMutatingId] = useState<number | null>(null);
    const [deleting, setDeleting] = useState(false);

    const getOfferStatus = (offer: ProductSale) => {
        if (!offer.is_active) {
            return {
                label: 'Inactiva',
                variant: 'secondary' as const,
                color: 'text-muted-foreground',
            };
        }

        const now = new Date();
        const start = new Date(offer.start_date);
        const end = offer.end_date ? new Date(offer.end_date) : null;

        if (start > now) {
            return {
                label: 'Programada',
                variant: 'outline' as const,
                color: 'text-blue-500',
            };
        }

        if (end && end < now) {
            return {
                label: 'Expirada',
                variant: 'secondary' as const,
                color: 'text-muted-foreground',
            };
        }

        return {
            label: 'Activa',
            variant: 'default' as const,
            color: 'text-green-500',
        };
    };

    const toggleOffer = (id: number) => {
        if (mutatingId === id) {
            return;
        }

        setMutatingId(id);
        router.patch(
            `${tenantPrefix}/offers/${id}/toggle`,
            {},
            {
                preserveState: true,
                onFinish: () => setMutatingId(null),
            },
        );
    };

    const handleDelete = () => {
        if (!showDelete || deleting) {
            return;
        }

        setDeleting(true);
        router.delete(`${tenantPrefix}/offers/${showDelete.id}`, {
            onSuccess: () => setShowDelete(null),
            onFinish: () => setDeleting(false),
        });
    };

    return (
        <>
            <Head title="Ofertas" />

            <div className="flex flex-col gap-5 p-6">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-extrabold">
                            Administración de Ofertas
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Gestiona ofertas y promociones para tus productos
                        </p>
                    </div>
                    <Button
                        size="sm"
                        onClick={() => {
                            setEditOffer(null);
                            setShowForm(true);
                        }}
                        className="glow-primary"
                    >
                        <Plus className="mr-1.5 h-4 w-4" />
                        Nueva Oferta
                    </Button>
                </div>

                {/* Offers list */}
                {offers.data.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-border/50 bg-card py-20 shadow-sm">
                        <Tags className="mb-3 h-16 w-16 text-muted-foreground opacity-30" />
                        <p className="text-lg font-medium text-muted-foreground">
                            No hay ofertas registradas
                        </p>
                        <p className="text-sm text-muted-foreground">
                            Crea tu primera oferta para atraer clientes
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                            {offers.data.map((offer) => {
                                const status = getOfferStatus(offer);

                                return (
                                    <div
                                        key={offer.id}
                                        className={cn(
                                            'card-hover rounded-xl border bg-card p-5 shadow-sm transition-all',
                                            offer.is_active
                                                ? 'border-primary/20'
                                                : 'border-border/40 opacity-60',
                                        )}
                                    >
                                        <div className="mb-3 flex items-start justify-between">
                                            <div>
                                                <h3 className="text-lg font-bold">
                                                    {offer.name}
                                                </h3>
                                                <div className="mt-1 flex items-center gap-2">
                                                    <Badge
                                                        variant={status.variant}
                                                        className="text-[10px]"
                                                    >
                                                        {status.label}
                                                    </Badge>
                                                    <span className="text-xs text-muted-foreground">
                                                        Prioridad:{' '}
                                                        {offer.priority}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="flex gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        toggleOffer(offer.id)
                                                    }
                                                    disabled={
                                                        mutatingId === offer.id
                                                    }
                                                    className={cn(
                                                        'flex min-h-9 min-w-9 items-center justify-center rounded-md transition-colors disabled:opacity-50',
                                                        offer.is_active
                                                            ? 'text-green-500 hover:bg-green-500/10'
                                                            : 'text-muted-foreground hover:bg-muted',
                                                    )}
                                                    aria-label={
                                                        offer.is_active
                                                            ? `Desactivar ${offer.name}`
                                                            : `Activar ${offer.name}`
                                                    }
                                                    title={
                                                        offer.is_active
                                                            ? 'Desactivar'
                                                            : 'Activar'
                                                    }
                                                >
                                                    <Power className="h-4 w-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setEditOffer(offer);
                                                        setShowForm(true);
                                                    }}
                                                    className="flex min-h-9 min-w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                                                    aria-label={`Editar ${offer.name}`}
                                                    title="Editar"
                                                >
                                                    <Pencil className="h-4 w-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setShowDelete(offer)
                                                    }
                                                    className="flex min-h-9 min-w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                                                    aria-label={`Eliminar ${offer.name}`}
                                                    title="Eliminar"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </div>
                                        </div>

                                        {/* Dates */}
                                        <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
                                            <Clock className="h-3.5 w-3.5" />
                                            <span>
                                                {new Date(
                                                    offer.start_date,
                                                ).toLocaleDateString('es-CL')}
                                            </span>
                                            <span>—</span>
                                            <span>
                                                {offer.end_date
                                                    ? new Date(
                                                          offer.end_date,
                                                      ).toLocaleDateString(
                                                          'es-CL',
                                                      )
                                                    : 'Sin fin'}
                                            </span>
                                        </div>

                                        {/* Rules */}
                                        <div className="space-y-1.5">
                                            {(offer.rules || []).map((rule) => (
                                                <div
                                                    key={rule.id}
                                                    className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2 text-xs"
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <Package className="h-3.5 w-3.5 text-primary" />
                                                        <span className="font-medium">
                                                            {rule.product
                                                                ?.name ||
                                                                'Producto'}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-muted-foreground">
                                                            Min:{' '}
                                                            {
                                                                rule.minimal_quantity
                                                            }
                                                        </span>
                                                        <Badge
                                                            variant="outline"
                                                            className="text-[10px]"
                                                        >
                                                            {rule.offer_type ===
                                                            'percentage'
                                                                ? `${rule.discount_value}%`
                                                                : formatCLP(
                                                                      rule.discount_value,
                                                                  )}
                                                        </Badge>
                                                    </div>
                                                </div>
                                            ))}
                                            {(!offer.rules ||
                                                offer.rules.length === 0) && (
                                                <p className="text-xs text-muted-foreground italic">
                                                    Sin reglas configuradas
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        <div className="rounded-xl border border-border/50 bg-card shadow-sm">
                            <PaginationBar data={offers} only={['offers']} />
                        </div>
                    </>
                )}
            </div>

            {/* ═══════ OFFER FORM DIALOG ═══════ */}
            {showForm && (
                <OfferFormDialog
                    key={editOffer?.id ?? 'new'}
                    open={showForm}
                    onClose={() => {
                        setShowForm(false);
                        setEditOffer(null);
                    }}
                    offer={editOffer}
                    products={products}
                    tenantPrefix={tenantPrefix}
                />
            )}

            {/* ═══════ DELETE DIALOG ═══════ */}
            <Dialog
                open={!!showDelete}
                onOpenChange={() => setShowDelete(null)}
            >
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-destructive">
                            <AlertCircle className="h-5 w-5" />
                            Eliminar Oferta
                        </DialogTitle>
                        <DialogDescription>
                            ¿Estás seguro de eliminar la oferta{' '}
                            <span className="font-bold">
                                {showDelete?.name}
                            </span>
                            ? Esta acción eliminará también todas sus reglas.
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

/* ═══════════════════════════════════════════════════════════
   OFFER FORM DIALOG
   ═══════════════════════════════════════════════════════════ */
function OfferFormDialog({
    open,
    onClose,
    offer,
    products,
    tenantPrefix,
}: {
    open: boolean;
    onClose: () => void;
    offer: ProductSale | null;
    products: Product[];
    tenantPrefix: string;
}) {
    const nextRuleKeyRef = useRef(1);
    const [name, setName] = useState(() => offer?.name ?? '');
    const [startDate, setStartDate] = useState(
        () =>
            offer?.start_date?.split('T')[0] ||
            new Date().toISOString().split('T')[0],
    );
    const [endDate, setEndDate] = useState(
        () => offer?.end_date?.split('T')[0] || '',
    );
    const [priority, setPriority] = useState(() => offer?.priority ?? 0);
    const [isActive, setIsActive] = useState(() => offer?.is_active ?? true);
    const [rules, setRules] = useState<RuleForm[]>(() =>
        (offer?.rules || []).map((r, idx) => ({
            rowKey: `offer-rule-init-${idx}-${r.id ?? r.product_id}`,
            product_id: r.product_id,
            offer_type: r.offer_type,
            minimal_quantity: r.minimal_quantity,
            discount_value: r.discount_value,
        })),
    );
    const [processing, setProcessing] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    const addRule = () => {
        setRules([
            ...rules,
            {
                rowKey: `offer-rule-${nextRuleKeyRef.current++}`,
                product_id: 0,
                offer_type: 'percentage',
                minimal_quantity: 1,
                discount_value: 0,
            },
        ]);
    };

    const updateRule = (
        index: number,
        field: keyof RuleForm,
        value: string | number,
    ) => {
        setRules((prev) =>
            prev.map((r, i) => {
                if (i !== index) {
                    return r;
                }

                return { ...r, [field]: value } as RuleForm;
            }),
        );
    };

    const removeRule = (index: number) =>
        setRules((prev) => prev.filter((_, i) => i !== index));

    const handleSubmit = () => {
        if (processing) {
            return;
        }

        setProcessing(true);
        setFormError(null);
        const data = {
            name,
            start_date: startDate,
            end_date: endDate || null,
            priority,
            is_active: isActive,
            rules,
        };

        if (offer) {
            router.put(`${tenantPrefix}/offers/${offer.id}`, data, {
                onSuccess: () => onClose(),
                onError: (errs) =>
                    setFormError(
                        Object.values(errs)[0] ||
                            'Error al actualizar la oferta.',
                    ),
                onFinish: () => setProcessing(false),
            });
        } else {
            router.post(`${tenantPrefix}/offers`, data, {
                onSuccess: () => onClose(),
                onError: (errs) =>
                    setFormError(
                        Object.values(errs)[0] || 'Error al crear la oferta.',
                    ),
                onFinish: () => setProcessing(false),
            });
        }
    };

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Tags className="h-5 w-5 text-primary" />
                        {offer ? 'Editar Oferta' : 'Nueva Oferta'}
                    </DialogTitle>
                </DialogHeader>

                <div className="space-y-5">
                    {/* Basic info */}
                    <div className="grid gap-3">
                        <div>
                            <Label>Nombre de la Oferta *</Label>
                            <Input
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="mt-1"
                                placeholder="Ej: Promo Verano 2026"
                            />
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div>
                                <Label>Fecha Inicio *</Label>
                                <Input
                                    type="date"
                                    value={startDate}
                                    onChange={(e) =>
                                        setStartDate(e.target.value)
                                    }
                                    className="mt-1 min-w-0"
                                />
                            </div>
                            <div>
                                <Label>Fecha Fin</Label>
                                <Input
                                    type="date"
                                    value={endDate}
                                    onChange={(e) => setEndDate(e.target.value)}
                                    className="mt-1 min-w-0"
                                />
                            </div>
                            <div>
                                <Label>Prioridad</Label>
                                <Input
                                    type="number"
                                    inputMode="numeric"
                                    min={0}
                                    value={priority}
                                    onChange={(e) =>
                                        setPriority(
                                            parseInt(e.target.value) || 0,
                                        )
                                    }
                                    className="mt-1"
                                />
                            </div>
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                            <Checkbox
                                checked={isActive}
                                onCheckedChange={(v) => setIsActive(!!v)}
                                id="offer-active"
                            />
                            <Label htmlFor="offer-active">Oferta activa</Label>
                        </div>
                    </div>

                    <Separator />

                    {/* Rules */}
                    <div>
                        <div className="mb-3 flex items-center justify-between">
                            <h3 className="flex items-center gap-2 font-semibold">
                                <Zap className="h-4 w-4 text-primary" />
                                Reglas de Descuento
                            </h3>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={addRule}
                            >
                                <Plus className="mr-1 h-3.5 w-3.5" />
                                Agregar Regla
                            </Button>
                        </div>

                        {rules.length === 0 ? (
                            <div className="rounded-xl border-2 border-dashed border-border/50 py-8 text-center text-sm text-muted-foreground">
                                <Tags className="mx-auto mb-2 h-8 w-8 opacity-30" />
                                Agrega reglas de descuento para esta oferta
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {rules.map((rule, index) => (
                                    <div
                                        key={rule.rowKey}
                                        className="animate-slide-in rounded-xl border border-border/40 bg-muted/20 p-4"
                                    >
                                        <div className="mb-2 flex items-center justify-between">
                                            <span className="text-xs font-semibold text-muted-foreground">
                                                Regla #{index + 1}
                                            </span>
                                            <button
                                                onClick={() =>
                                                    removeRule(index)
                                                }
                                                className="text-muted-foreground hover:text-destructive"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="col-span-2">
                                                <Label className="text-xs">
                                                    Producto
                                                </Label>
                                                <ProductCombobox
                                                    products={products}
                                                    value={rule.product_id}
                                                    onChange={(pid) =>
                                                        updateRule(
                                                            index,
                                                            'product_id',
                                                            pid,
                                                        )
                                                    }
                                                    placeholder="Seleccionar producto..."
                                                />
                                            </div>
                                            <div>
                                                <Label className="text-xs">
                                                    Tipo de Descuento
                                                </Label>
                                                <Select
                                                    onValueChange={(v) =>
                                                        updateRule(
                                                            index,
                                                            'offer_type',
                                                            v,
                                                        )
                                                    }
                                                    value={rule.offer_type}
                                                >
                                                    <SelectTrigger className="mt-1 h-9">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="percentage">
                                                            Porcentaje (%)
                                                        </SelectItem>
                                                        <SelectItem value="fixed">
                                                            Monto Fijo ($)
                                                        </SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div>
                                                <Label className="text-xs">
                                                    Cantidad Mínima
                                                </Label>
                                                <Input
                                                    type="number"
                                                    step="any"
                                                    inputMode="decimal"
                                                    min={0.001}
                                                    value={
                                                        rule.minimal_quantity
                                                    }
                                                    onChange={(e) =>
                                                        updateRule(
                                                            index,
                                                            'minimal_quantity',
                                                            Math.max(
                                                                0.001,
                                                                parseFloat(
                                                                    e.target
                                                                        .value,
                                                                ) || 0.001,
                                                            ),
                                                        )
                                                    }
                                                    className="mt-1 h-9"
                                                />
                                            </div>
                                            <div className="col-span-2">
                                                <Label className="text-xs">
                                                    Valor del Descuento{' '}
                                                    {rule.offer_type ===
                                                    'percentage'
                                                        ? '(%)'
                                                        : '($)'}
                                                </Label>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    step={
                                                        rule.offer_type ===
                                                        'percentage'
                                                            ? 1
                                                            : 100
                                                    }
                                                    value={rule.discount_value}
                                                    onChange={(e) =>
                                                        updateRule(
                                                            index,
                                                            'discount_value',
                                                            parseFloat(
                                                                e.target.value,
                                                            ) || 0,
                                                        )
                                                    }
                                                    className="mt-1 h-9"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {formError && (
                    <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                        {formError}
                    </p>
                )}

                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleSubmit}
                        disabled={
                            processing ||
                            !name ||
                            !startDate ||
                            rules.length === 0 ||
                            rules.some((r) => !r.product_id)
                        }
                        className="glow-primary"
                    >
                        {offer ? 'Actualizar Oferta' : 'Crear Oferta'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

Offers.layout = {
    breadcrumbs: [{ title: 'Ofertas', href: '/offers' }],
};
