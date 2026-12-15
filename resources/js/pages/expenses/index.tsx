import { Head, router, usePage } from '@inertiajs/react';
import { Plus, ReceiptText, Trash2 } from 'lucide-react';
import { useState } from 'react';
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
import { formatCLP } from '@/lib/utils';
import type { Expense, PaginatedData, SharedData } from '@/types';

const CATEGORIES = [
    { value: 'arriendo', label: 'Arriendo' },
    { value: 'servicios', label: 'Servicios (Luz/Agua/Internet)' },
    { value: 'sueldos', label: 'Sueldos' },
    { value: 'insumos', label: 'Insumos / Bolsas' },
    { value: 'otros', label: 'Otros' },
] as const;

export default function Expenses({
    expenses,
}: {
    expenses: PaginatedData<Expense>;
}) {
    const { current_tenant } = usePage<SharedData>().props;
    const tenantPrefix = current_tenant ? `/${current_tenant}` : '/default';

    const [showForm, setShowForm] = useState(false);
    const [deletingExpense, setDeletingExpense] = useState<Expense | null>(
        null,
    );
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});
    const [form, setForm] = useState({
        category: 'servicios' as Expense['category'],
        description: '',
        amount: 0,
        expense_date: new Date().toISOString().slice(0, 10),
    });
    const [processing, setProcessing] = useState(false);

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();

        if (processing) {
            return;
        }

        setProcessing(true);
        setFormErrors({});
        router.post(`${tenantPrefix}/expenses`, form, {
            onSuccess: () => {
                setShowForm(false);
                setForm({
                    category: 'servicios',
                    description: '',
                    amount: 0,
                    expense_date: new Date().toISOString().slice(0, 10),
                });
            },
            onError: (errs) => setFormErrors(errs as Record<string, string>),
            onFinish: () => setProcessing(false),
        });
    };

    const handleDelete = () => {
        if (!deletingExpense || processing) {
            return;
        }

        setProcessing(true);
        router.delete(`${tenantPrefix}/expenses/${deletingExpense.id}`, {
            onSuccess: () => setDeletingExpense(null),
            onFinish: () => setProcessing(false),
        });
    };

    return (
        <>
            <Head title="Gastos Operativos" />

            <div className="flex flex-col gap-5 p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-extrabold">
                            Gastos Operativos
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Registra arriendo, servicios básicos, sueldos y
                            otros egresos del local.
                        </p>
                    </div>
                    <Button
                        size="sm"
                        onClick={() => setShowForm(true)}
                        className="glow-primary"
                    >
                        <Plus className="mr-1.5 h-4 w-4" />
                        Registrar Gasto
                    </Button>
                </div>

                <div className="overflow-hidden rounded-xl border border-border/50 bg-card shadow-sm">
                    {expenses.data.length === 0 ? (
                        <div className="py-12 text-center text-muted-foreground">
                            <ReceiptText className="mx-auto mb-2 h-10 w-10 opacity-30" />
                            <p>No hay gastos registrados</p>
                        </div>
                    ) : (
                        <div className="divide-y divide-border/40">
                            {expenses.data.map((exp) => (
                                <div
                                    key={exp.id}
                                    className="flex items-center justify-between gap-4 px-4 py-3"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                            <Badge
                                                variant="outline"
                                                className="capitalize"
                                            >
                                                {exp.category}
                                            </Badge>
                                            <p className="truncate font-semibold">
                                                {exp.description}
                                            </p>
                                        </div>
                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                            {exp.expense_date} ·{' '}
                                            {exp.user?.name ?? 'Usuario'}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="font-bold text-destructive">
                                            -{formatCLP(exp.amount)}
                                        </span>
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            aria-label={`Eliminar gasto ${exp.description}`}
                                            onClick={() =>
                                                setDeletingExpense(exp)
                                            }
                                            className="h-9 w-9 text-destructive hover:bg-destructive/10"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                    <PaginationBar data={expenses} only={['expenses']} />
                </div>
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="sm:max-w-md">
                    <form onSubmit={handleSave} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>Registrar Gasto</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-3">
                            <div>
                                <Label htmlFor="exp-cat">Categoría</Label>
                                <Select
                                    value={form.category}
                                    onValueChange={(v) =>
                                        setForm({
                                            ...form,
                                            category: v as Expense['category'],
                                        })
                                    }
                                >
                                    <SelectTrigger
                                        id="exp-cat"
                                        className="mt-1"
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {CATEGORIES.map((c) => (
                                            <SelectItem
                                                key={c.value}
                                                value={c.value}
                                            >
                                                {c.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div>
                                <Label htmlFor="exp-desc">Descripción *</Label>
                                <Input
                                    id="exp-desc"
                                    value={form.description}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            description: e.target.value,
                                        })
                                    }
                                    required
                                    className="mt-1"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <Label htmlFor="exp-amount">
                                        Monto (CLP) *
                                    </Label>
                                    <Input
                                        id="exp-amount"
                                        type="number"
                                        inputMode="numeric"
                                        min={1}
                                        value={form.amount || ''}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                amount: Math.max(
                                                    0,
                                                    parseInt(
                                                        e.target.value,
                                                        10,
                                                    ) || 0,
                                                ),
                                            })
                                        }
                                        required
                                        className="mt-1"
                                    />
                                    {formErrors.amount && (
                                        <p className="mt-1 text-xs text-destructive">
                                            {formErrors.amount}
                                        </p>
                                    )}
                                </div>
                                <div>
                                    <Label htmlFor="exp-date">Fecha *</Label>
                                    <Input
                                        id="exp-date"
                                        type="date"
                                        value={form.expense_date}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                expense_date: e.target.value,
                                            })
                                        }
                                        required
                                        className="mt-1"
                                    />
                                </div>
                            </div>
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
                                Guardar Gasto
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog
                open={!!deletingExpense}
                onOpenChange={() => setDeletingExpense(null)}
            >
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle className="text-destructive">
                            Eliminar Gasto
                        </DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-muted-foreground">
                        ¿Eliminar el gasto{' '}
                        <span className="font-semibold text-foreground">
                            {deletingExpense?.description}
                        </span>
                        ?
                    </p>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDeletingExpense(null)}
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

Expenses.layout = {
    breadcrumbs: [{ title: 'Gastos', href: '/expenses' }],
};
