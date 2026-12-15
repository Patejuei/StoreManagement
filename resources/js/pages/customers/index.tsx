import { Head, router, usePage } from '@inertiajs/react';
import { Banknote, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PaginationBar } from '@/components/pagination-bar';
import { Badge } from '@/components/ui/badge';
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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { cn, formatCLP } from '@/lib/utils';
import type { Customer, PaginatedData, SharedData } from '@/types';

export default function Customers({
    customers,
    filters,
}: {
    customers: PaginatedData<Customer>;
    filters?: { search?: string };
}) {
    const { current_tenant, auth } = usePage<SharedData>().props;
    const tenantPrefix = current_tenant ? `/${current_tenant}` : '/default';
    const isOwnerOrManager =
        Boolean(auth.user?.is_super_admin) ||
        auth.user?.role === 'owner' ||
        auth.user?.role === 'manager';

    const [search, setSearch] = useState(filters?.search ?? '');
    const isInitialMount = useRef(true);

    useEffect(() => {
        if (isInitialMount.current) {
            isInitialMount.current = false;

            return;
        }

        const timer = setTimeout(() => {
            router.get(`${tenantPrefix}/customers`, search ? { search } : {}, {
                preserveState: true,
                replace: true,
                only: ['customers', 'filters'],
            });
        }, 300);

        return () => clearTimeout(timer);
    }, [search, tenantPrefix]);

    const [showForm, setShowForm] = useState(false);
    const [editCustomer, setEditCustomer] = useState<Customer | null>(null);
    const [payingCustomer, setPayingCustomer] = useState<Customer | null>(null);
    const [deletingCustomer, setDeletingCustomer] = useState<Customer | null>(
        null,
    );
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});
    const [paymentError, setPaymentError] = useState<string | null>(null);
    const [form, setForm] = useState({
        name: '',
        rut: '',
        phone: '',
        email: '',
        credit_limit: 50000,
    });
    const [paymentForm, setPaymentForm] = useState({
        amount: 0,
        payment_method: 'cash' as 'cash' | 'card' | 'transfer',
        notes: '',
    });
    const [processing, setProcessing] = useState(false);

    const openCreate = () => {
        setEditCustomer(null);
        setFormErrors({});
        setForm({
            name: '',
            rut: '',
            phone: '',
            email: '',
            credit_limit: isOwnerOrManager ? 50000 : 0,
        });
        setShowForm(true);
    };

    const openEdit = (c: Customer) => {
        setEditCustomer(c);
        setFormErrors({});
        setForm({
            name: c.name,
            rut: c.rut || '',
            phone: c.phone || '',
            email: c.email || '',
            credit_limit: c.credit_limit,
        });
        setShowForm(true);
    };

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();

        if (processing) {
            return;
        }

        setProcessing(true);
        setFormErrors({});
        const payload = isOwnerOrManager
            ? form
            : {
                  name: form.name,
                  rut: form.rut,
                  phone: form.phone,
                  email: form.email,
              };

        if (editCustomer) {
            router.put(
                `${tenantPrefix}/customers/${editCustomer.id}`,
                payload,
                {
                    onSuccess: () => setShowForm(false),
                    onError: (errs) =>
                        setFormErrors(errs as Record<string, string>),
                    onFinish: () => setProcessing(false),
                },
            );
        } else {
            router.post(`${tenantPrefix}/customers`, payload, {
                onSuccess: () => setShowForm(false),
                onError: (errs) =>
                    setFormErrors(errs as Record<string, string>),
                onFinish: () => setProcessing(false),
            });
        }
    };

    const handlePayment = (e: React.FormEvent) => {
        e.preventDefault();

        if (!payingCustomer || paymentForm.amount <= 0 || processing) {
            return;
        }

        setProcessing(true);
        setPaymentError(null);
        router.post(
            `${tenantPrefix}/customers/${payingCustomer.id}/payments`,
            paymentForm,
            {
                onSuccess: () => {
                    setPayingCustomer(null);
                    setPaymentForm({
                        amount: 0,
                        payment_method: 'cash',
                        notes: '',
                    });
                },
                onError: (errs) => {
                    const first = Object.values(errs)[0];
                    setPaymentError(first || 'No se pudo registrar el abono.');
                },
                onFinish: () => setProcessing(false),
            },
        );
    };

    const handleDelete = () => {
        if (!deletingCustomer || processing) {
            return;
        }

        setProcessing(true);
        router.delete(`${tenantPrefix}/customers/${deletingCustomer.id}`, {
            onSuccess: () => setDeletingCustomer(null),
            onFinish: () => setProcessing(false),
        });
    };

    const totalReceivable = customers.data.reduce((s, c) => s + c.balance, 0);

    return (
        <>
            <Head title="Clientes y Fiado" />

            <div className="flex flex-col gap-5 p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-extrabold">
                            Clientes y Cuentas Corrientes
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Por cobrar en página ({customers.total} clientes):{' '}
                            <span className="font-bold text-primary">
                                {formatCLP(totalReceivable)}
                            </span>
                        </p>
                    </div>
                    <Button
                        size="sm"
                        onClick={openCreate}
                        className="glow-primary"
                    >
                        <Plus className="mr-1.5 h-4 w-4" />
                        Nuevo Cliente
                    </Button>
                </div>

                <div className="neo-focus relative rounded-lg border border-border/50 bg-background">
                    <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar cliente por nombre, RUT o teléfono..."
                        type="search"
                        enterKeyHint="search"
                        className="h-10 w-full rounded-lg bg-transparent pr-4 pl-10 text-base outline-none sm:text-sm"
                    />
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {customers.data.length === 0 ? (
                        <div className="col-span-full rounded-xl border border-border/50 bg-card py-12 text-center text-muted-foreground">
                            <Users className="mx-auto mb-2 h-10 w-10 opacity-30" />
                            <p>No hay clientes registrados</p>
                        </div>
                    ) : (
                        customers.data.map((c) => (
                            <div
                                key={c.id}
                                className="flex flex-col justify-between rounded-xl border border-border/50 bg-card p-4 shadow-sm"
                            >
                                <div>
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <p className="font-bold">
                                                {c.name}
                                            </p>
                                            {c.rut && (
                                                <p className="font-mono text-xs text-muted-foreground">
                                                    {c.rut}
                                                </p>
                                            )}
                                        </div>
                                        <Badge
                                            variant={
                                                c.balance > 0
                                                    ? 'destructive'
                                                    : 'secondary'
                                            }
                                        >
                                            {c.balance > 0
                                                ? 'Con deuda'
                                                : 'Al día'}
                                        </Badge>
                                    </div>
                                    <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-2.5 text-xs">
                                        <div>
                                            <span className="text-muted-foreground">
                                                Deuda actual
                                            </span>
                                            <p
                                                className={cn(
                                                    'text-sm font-bold',
                                                    c.balance > 0
                                                        ? 'text-destructive'
                                                        : 'text-foreground',
                                                )}
                                            >
                                                {formatCLP(c.balance)}
                                            </p>
                                        </div>
                                        <div>
                                            <span className="text-muted-foreground">
                                                Límite fiado
                                            </span>
                                            <p className="text-sm font-semibold">
                                                {formatCLP(c.credit_limit)}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-3 flex items-center justify-end gap-1.5">
                                    {c.balance > 0 && (
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => {
                                                setPayingCustomer(c);
                                                setPaymentForm({
                                                    amount: c.balance,
                                                    payment_method: 'cash',
                                                    notes: '',
                                                });
                                            }}
                                            className="h-8 gap-1 text-xs"
                                        >
                                            <Banknote className="h-3.5 w-3.5" />
                                            Abonar
                                        </Button>
                                    )}
                                    <Button
                                        size="icon"
                                        variant="ghost"
                                        aria-label={`Editar ${c.name}`}
                                        onClick={() => openEdit(c)}
                                        className="h-8 w-8"
                                    >
                                        <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                    {isOwnerOrManager && c.balance === 0 && (
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            aria-label={`Eliminar ${c.name}`}
                                            onClick={() =>
                                                setDeletingCustomer(c)
                                            }
                                            className="h-9 w-9 text-destructive hover:bg-destructive/10"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    )}
                                </div>
                            </div>
                        ))
                    )}
                </div>

                <div className="rounded-xl border border-border/50 bg-card shadow-sm">
                    <PaginationBar
                        data={customers}
                        only={['customers', 'filters']}
                    />
                </div>
            </div>

            {/* Form Dialog */}
            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="sm:max-w-md">
                    <form onSubmit={handleSave} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>
                                {editCustomer
                                    ? 'Editar Cliente'
                                    : 'Nuevo Cliente'}
                            </DialogTitle>
                        </DialogHeader>
                        <div className="grid gap-3">
                            <div>
                                <Label htmlFor="cust-name">Nombre *</Label>
                                <Input
                                    id="cust-name"
                                    value={form.name}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            name: e.target.value,
                                        })
                                    }
                                    required
                                    className="mt-1"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <Label htmlFor="cust-rut">RUT</Label>
                                    <Input
                                        id="cust-rut"
                                        value={form.rut}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                rut: e.target.value,
                                            })
                                        }
                                        className="mt-1"
                                    />
                                </div>
                                <div>
                                    <Label htmlFor="cust-phone">Teléfono</Label>
                                    <Input
                                        id="cust-phone"
                                        value={form.phone}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                phone: e.target.value,
                                            })
                                        }
                                        className="mt-1"
                                    />
                                </div>
                            </div>
                            <div>
                                <Label htmlFor="cust-email">Email</Label>
                                <Input
                                    id="cust-email"
                                    type="email"
                                    value={form.email}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            email: e.target.value,
                                        })
                                    }
                                    className="mt-1"
                                />
                                {formErrors.email && (
                                    <p className="mt-1 text-xs text-destructive">
                                        {formErrors.email}
                                    </p>
                                )}
                            </div>
                            {isOwnerOrManager && (
                                <div>
                                    <Label htmlFor="cust-limit">
                                        Límite de Crédito / Fiado (CLP) *
                                    </Label>
                                    <Input
                                        id="cust-limit"
                                        type="number"
                                        inputMode="numeric"
                                        min={0}
                                        value={form.credit_limit}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                credit_limit: Math.max(
                                                    0,
                                                    parseInt(
                                                        e.target.value,
                                                        10,
                                                    ) || 0,
                                                ),
                                            })
                                        }
                                        className="mt-1"
                                    />
                                    {formErrors.credit_limit && (
                                        <p className="mt-1 text-xs text-destructive">
                                            {formErrors.credit_limit}
                                        </p>
                                    )}
                                </div>
                            )}
                            {formErrors.name && (
                                <p className="text-xs text-destructive">
                                    {formErrors.name}
                                </p>
                            )}
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setShowForm(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={processing}
                                className="glow-primary"
                            >
                                Guardar
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Payment Dialog */}
            <Dialog
                open={!!payingCustomer}
                onOpenChange={() => setPayingCustomer(null)}
            >
                <DialogContent className="sm:max-w-sm">
                    <form onSubmit={handlePayment} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>
                                Registrar Abono — {payingCustomer?.name}
                            </DialogTitle>
                        </DialogHeader>
                        <div className="space-y-3">
                            <div>
                                <Label htmlFor="pay-amount">
                                    Monto a abonar (CLP) *
                                </Label>
                                <Input
                                    id="pay-amount"
                                    type="number"
                                    inputMode="numeric"
                                    min={1}
                                    max={payingCustomer?.balance}
                                    value={paymentForm.amount || ''}
                                    onChange={(e) =>
                                        setPaymentForm({
                                            ...paymentForm,
                                            amount: Math.max(
                                                0,
                                                parseInt(e.target.value, 10) ||
                                                    0,
                                            ),
                                        })
                                    }
                                    className="mt-1"
                                />
                                {paymentError && (
                                    <p className="mt-1 text-xs text-destructive">
                                        {paymentError}
                                    </p>
                                )}
                            </div>
                            <div>
                                <Label htmlFor="pay-method">
                                    Método de pago
                                </Label>
                                <Select
                                    value={paymentForm.payment_method}
                                    onValueChange={(v) =>
                                        setPaymentForm({
                                            ...paymentForm,
                                            payment_method: v as
                                                | 'cash'
                                                | 'card'
                                                | 'transfer',
                                        })
                                    }
                                >
                                    <SelectTrigger
                                        id="pay-method"
                                        className="mt-1"
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="cash">
                                            Efectivo
                                        </SelectItem>
                                        <SelectItem value="card">
                                            Tarjeta
                                        </SelectItem>
                                        <SelectItem value="transfer">
                                            Transferencia
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div>
                                <Label htmlFor="pay-notes">Notas</Label>
                                <Input
                                    id="pay-notes"
                                    value={paymentForm.notes}
                                    onChange={(e) =>
                                        setPaymentForm({
                                            ...paymentForm,
                                            notes: e.target.value,
                                        })
                                    }
                                    className="mt-1"
                                />
                            </div>
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setPayingCustomer(null)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                disabled={processing}
                                className="glow-primary"
                            >
                                Confirmar Abono
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation Dialog */}
            <Dialog
                open={!!deletingCustomer}
                onOpenChange={() => setDeletingCustomer(null)}
            >
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle className="text-destructive">
                            Eliminar Cliente
                        </DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-muted-foreground">
                        ¿Seguro que deseas eliminar a{' '}
                        <span className="font-semibold text-foreground">
                            {deletingCustomer?.name}
                        </span>
                        ?
                    </p>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDeletingCustomer(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={processing}
                            onClick={handleDelete}
                        >
                            {processing ? 'Eliminando...' : 'Eliminar'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

Customers.layout = {
    breadcrumbs: [{ title: 'Clientes', href: '/customers' }],
};
