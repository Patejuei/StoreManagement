import { router } from '@inertiajs/react';
import { ArrowDownCircle, ArrowUpCircle } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn, formatCLP } from '@/lib/utils';
import type { CashMovement } from '@/types';

export function CashMovementDialog({
    open,
    onClose,
    sessionId,
    movements,
    tenantPrefix,
}: {
    open: boolean;
    onClose: () => void;
    sessionId: number | undefined;
    movements: CashMovement[];
    tenantPrefix: string;
}) {
    const [type, setType] = useState<'in' | 'out'>('out');
    const [amount, setAmount] = useState<number>(0);
    const [reason, setReason] = useState('');
    const [processing, setProcessing] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (!sessionId || amount <= 0 || !reason.trim()) {
            return;
        }

        setProcessing(true);
        setErrorMsg(null);

        router.post(
            `${tenantPrefix}/pos/cash-movement`,
            {
                session_id: sessionId,
                type,
                amount,
                reason: reason.trim(),
            },
            {
                onSuccess: () => {
                    setAmount(0);
                    setReason('');
                    onClose();
                },
                onError: (errs) => {
                    const first = Object.values(errs)[0];
                    setErrorMsg(first || 'No se pudo registrar el movimiento.');
                },
                onFinish: () => setProcessing(false),
            },
        );
    };

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
                <form onSubmit={handleSubmit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>Movimientos de Caja</DialogTitle>
                        <DialogDescription>
                            Registra ingresos de sencillo o retiros / pagos en
                            efectivo del turno.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => setType('in')}
                            className={cn(
                                'flex items-center justify-center gap-2 rounded-xl border-2 py-2.5 text-sm font-semibold transition-all',
                                type === 'in'
                                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                    : 'border-border/50 hover:border-emerald-500/30',
                            )}
                        >
                            <ArrowDownCircle className="h-4 w-4" />
                            Ingreso
                        </button>
                        <button
                            type="button"
                            onClick={() => setType('out')}
                            className={cn(
                                'flex items-center justify-center gap-2 rounded-xl border-2 py-2.5 text-sm font-semibold transition-all',
                                type === 'out'
                                    ? 'border-destructive bg-destructive/10 text-destructive'
                                    : 'border-border/50 hover:border-destructive/30',
                            )}
                        >
                            <ArrowUpCircle className="h-4 w-4" />
                            Retiro / Pago
                        </button>
                    </div>

                    <div className="space-y-3">
                        <div>
                            <Label htmlFor="cash-mov-amount">
                                Monto (CLP) *
                            </Label>
                            <Input
                                id="cash-mov-amount"
                                type="number"
                                inputMode="numeric"
                                min={1}
                                value={amount || ''}
                                onChange={(e) =>
                                    setAmount(
                                        Math.max(
                                            0,
                                            parseInt(e.target.value, 10) || 0,
                                        ),
                                    )
                                }
                                className="mt-1"
                            />
                        </div>
                        <div>
                            <Label htmlFor="cash-mov-reason">Motivo *</Label>
                            <Input
                                id="cash-mov-reason"
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder="Ej: Pago proveedor pan / Sencillo inicial"
                                className="mt-1"
                            />
                        </div>
                    </div>

                    {errorMsg && (
                        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                            {errorMsg}
                        </p>
                    )}

                    {movements.length > 0 && (
                        <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-border/50 bg-muted/20 p-2.5">
                            <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                                Movimientos del turno
                            </p>
                            {movements.map((m) => (
                                <div
                                    key={m.id}
                                    className="flex items-center justify-between text-xs"
                                >
                                    <span className="truncate pr-2">
                                        {m.reason}
                                    </span>
                                    <span
                                        className={cn(
                                            'shrink-0 font-semibold',
                                            m.type === 'in'
                                                ? 'text-emerald-500'
                                                : 'text-destructive',
                                        )}
                                    >
                                        {m.type === 'in' ? '+' : '-'}
                                        {formatCLP(m.amount)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            Cerrar
                        </Button>
                        <Button
                            type="submit"
                            disabled={
                                processing || amount <= 0 || !reason.trim()
                            }
                            className="glow-primary"
                        >
                            {processing ? 'Guardando...' : 'Registrar'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
