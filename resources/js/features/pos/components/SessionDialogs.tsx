import { router } from '@inertiajs/react';
import { DollarSign, LogOut } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { cn, formatCLP } from '@/lib/utils';
import type { CashMovement, SaleSession } from '@/types';
import { DENOMINATIONS } from '../constants';
import { DenominationCounter } from './DenominationCounter';

const initialCounts = () =>
    Object.fromEntries(DENOMINATIONS.map((d) => [d.value, 0]));

export function StartSessionDialog({
    open,
    onClose,
    tenantPrefix,
}: {
    open: boolean;
    onClose: () => void;
    tenantPrefix: string;
}) {
    const [counts, setCounts] = useState<Record<number, number>>(initialCounts);
    const [processing, setProcessing] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const total = DENOMINATIONS.reduce(
        (sum, d) => sum + d.value * (counts[d.value] || 0),
        0,
    );

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setProcessing(true);
        setErrorMsg(null);
        router.post(
            `${tenantPrefix}/pos/start-session`,
            { start_cash: total },
            {
                onError: (errs) => {
                    const first = Object.values(errs)[0];
                    setErrorMsg(
                        first || 'No se pudo iniciar la sesión de caja.',
                    );
                },
                onFinish: () => setProcessing(false),
            },
        );
    };

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={handleSubmit}>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-xl">
                            <DollarSign className="h-6 w-6 text-primary" />
                            Iniciar Sesión de Caja
                        </DialogTitle>
                        <DialogDescription>
                            Ingresa la cantidad de billetes y monedas para abrir
                            la caja.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="my-4 max-h-[55vh] overflow-y-auto pr-1">
                        <DenominationCounter
                            counts={counts}
                            onChange={(val, count) =>
                                setCounts((prev) => ({ ...prev, [val]: count }))
                            }
                        />
                    </div>

                    <Separator />

                    <div className="my-4 flex items-center justify-between text-xl font-bold">
                        <span>Total Inicial:</span>
                        <span className="text-primary">{formatCLP(total)}</span>
                    </div>

                    {errorMsg && (
                        <p className="mb-3 rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                            {errorMsg}
                        </p>
                    )}

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            disabled={processing}
                            className="glow-primary"
                        >
                            Iniciar Caja
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function EndSessionDialog({
    open,
    onClose,
    session,
    cashMovements = [],
    tenantPrefix,
}: {
    open: boolean;
    onClose: () => void;
    session: SaleSession | null;
    cashMovements?: CashMovement[];
    tenantPrefix: string;
}) {
    const [counts, setCounts] = useState<Record<number, number>>(initialCounts);
    const [closingNotes, setClosingNotes] = useState('');
    const [processing, setProcessing] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const total = DENOMINATIONS.reduce(
        (sum, d) => sum + d.value * (counts[d.value] || 0),
        0,
    );
    const cashIn = cashMovements
        .filter((m) => m.type === 'in')
        .reduce((s, m) => s + m.amount, 0);
    const cashOut = cashMovements
        .filter((m) => m.type === 'out')
        .reduce((s, m) => s + m.amount, 0);
    const expected =
        (session?.start_cash ?? 0) +
        (session?.total_cash_sales ?? 0) +
        cashIn -
        cashOut;
    const difference = total - expected;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (!session) {
            return;
        }

        setProcessing(true);
        setErrorMsg(null);
        router.post(
            `${tenantPrefix}/pos/end-session`,
            {
                session_id: session.id,
                end_cash: total,
                closing_notes: closingNotes.trim() || null,
            },
            {
                onSuccess: () => onClose(),
                onError: (errs) => {
                    const first = Object.values(errs)[0];
                    setErrorMsg(
                        first || 'No se pudo cerrar la sesión de caja.',
                    );
                },
                onFinish: () => setProcessing(false),
            },
        );
    };

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
                <form onSubmit={handleSubmit}>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-xl">
                            <LogOut className="h-6 w-6 text-primary" />
                            Cerrar Sesión de Caja
                        </DialogTitle>
                        <DialogDescription>
                            Cuenta el efectivo actual en la caja.
                        </DialogDescription>
                    </DialogHeader>

                    {session && (
                        <div className="my-4 grid grid-cols-2 gap-3 rounded-xl bg-muted/40 p-4">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Efectivo Inicial
                                </p>
                                <p className="font-bold">
                                    {formatCLP(session.start_cash)}
                                </p>
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Ventas Efectivo
                                </p>
                                <p className="font-bold text-primary">
                                    {formatCLP(session.total_cash_sales)}
                                </p>
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Ventas Tarjeta
                                </p>
                                <p className="font-bold">
                                    {formatCLP(session.total_card_sales)}
                                </p>
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Ventas Transferencia
                                </p>
                                <p className="font-bold">
                                    {formatCLP(session.total_transfer_sales)}
                                </p>
                            </div>
                        </div>
                    )}

                    <div className="space-y-3">
                        <h3 className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">
                            Conteo de Efectivo
                        </h3>
                        <DenominationCounter
                            compact
                            counts={counts}
                            onChange={(val, count) =>
                                setCounts((prev) => ({ ...prev, [val]: count }))
                            }
                        />
                    </div>

                    <Separator className="my-4" />

                    <div className="mb-4 space-y-1">
                        <div className="flex justify-between text-lg font-bold">
                            <span>Efectivo Contado:</span>
                            <span className="text-primary">
                                {formatCLP(total)}
                            </span>
                        </div>
                        <div className="flex justify-between text-sm">
                            <span className="text-muted-foreground">
                                Efectivo Esperado:
                            </span>
                            <span>{formatCLP(expected)}</span>
                        </div>
                        <div
                            className={cn(
                                'flex justify-between text-sm font-semibold',
                                difference >= 0
                                    ? 'text-green-500'
                                    : 'text-destructive',
                            )}
                        >
                            <span>Diferencia:</span>
                            <span>
                                {difference >= 0 ? '+' : ''}
                                {formatCLP(difference)}
                            </span>
                        </div>
                    </div>

                    <div className="mb-4">
                        <textarea
                            value={closingNotes}
                            onChange={(e) => setClosingNotes(e.target.value)}
                            placeholder="Observaciones de cierre (opcional)..."
                            rows={2}
                            className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        />
                    </div>

                    {errorMsg && (
                        <p className="mb-3 rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                            {errorMsg}
                        </p>
                    )}

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            disabled={processing}
                            variant="destructive"
                        >
                            Cerrar Caja
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
