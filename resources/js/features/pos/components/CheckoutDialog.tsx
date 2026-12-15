import { router } from '@inertiajs/react';
import {
    ArrowRightLeft,
    Banknote,
    CreditCard,
    Split,
    UserCheck,
} from 'lucide-react';
import { useState } from 'react';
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
import { cn, formatCLP } from '@/lib/utils';
import type { Customer } from '@/types';
import type { PosCartItem, PosReceiptData } from '../constants';

interface CheckoutDialogProps {
    open: boolean;
    onClose: () => void;
    subtotal: number;
    totalDiscount: number;
    total: number;
    sessionId: number | undefined;
    cart: PosCartItem[];
    customers?: Customer[];
    getItemDiscount: (
        productId: number,
        quantity: number,
        unitPrice: number,
    ) => number;
    tenantPrefix: string;
    onSaleCompleted: (receipt: PosReceiptData) => void;
}

export function CheckoutDialog({
    open,
    onClose,
    subtotal,
    totalDiscount,
    total,
    sessionId,
    cart,
    customers = [],
    getItemDiscount,
    tenantPrefix,
    onSaleCompleted,
}: CheckoutDialogProps) {
    const [paymentMethod, setPaymentMethod] = useState<
        'cash' | 'card' | 'transfer' | 'credit'
    >('cash');
    const [customerId, setCustomerId] = useState<string>('');
    const [isMixed, setIsMixed] = useState(false);
    const [mixedAmounts, setMixedAmounts] = useState<{
        cash: number;
        card: number;
        transfer: number;
    }>({
        cash: 0,
        card: 0,
        transfer: 0,
    });
    const [cashReceived, setCashReceived] = useState(0);
    const [processing, setProcessing] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const mixedSum =
        mixedAmounts.cash + mixedAmounts.card + mixedAmounts.transfer;
    const change = cashReceived - total;
    const isCashInsufficient =
        !isMixed && paymentMethod === 'cash' && cashReceived < total;
    const isCreditInvalid =
        !isMixed && paymentMethod === 'credit' && !customerId;
    const isMixedInvalid = isMixed && mixedSum !== total;

    const handleCheckout = (e: React.FormEvent) => {
        e.preventDefault();

        if (
            !sessionId ||
            processing ||
            isCashInsufficient ||
            isMixedInvalid ||
            isCreditInvalid
        ) {
            return;
        }

        const receiptItems = cart.map((item) => {
            const discount = getItemDiscount(
                item.product.id,
                item.quantity,
                item.unitPrice,
            );

            return {
                name: item.product.name,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                discount,
                total: Math.round(item.unitPrice * item.quantity) - discount,
            };
        });

        const paymentsPayload = isMixed
            ? (['cash', 'card', 'transfer'] as const)
                  .filter((m) => mixedAmounts[m] > 0)
                  .map((m) => ({ payment_method: m, amount: mixedAmounts[m] }))
            : [{ payment_method: paymentMethod, amount: total }];

        setProcessing(true);
        setErrorMsg(null);

        router.post(
            `${tenantPrefix}/pos/checkout`,
            {
                session_id: sessionId,
                customer_id: customerId ? Number(customerId) : null,
                items: cart.map((item) => ({
                    product_id: item.product.id,
                    quantity: item.quantity,
                })),
                payments: paymentsPayload,
            },
            {
                onSuccess: () => {
                    const receipt: PosReceiptData = {
                        date: new Date().toLocaleString('es-CL'),
                        paymentMethod:
                            paymentsPayload[0]?.payment_method ?? 'cash',
                        payments: paymentsPayload,
                        items: receiptItems,
                        subtotal,
                        totalDiscount,
                        total,
                        cashReceived:
                            !isMixed && paymentMethod === 'cash'
                                ? cashReceived
                                : undefined,
                        change:
                            !isMixed && paymentMethod === 'cash'
                                ? Math.max(0, change)
                                : undefined,
                    };
                    setCashReceived(0);
                    setPaymentMethod('cash');
                    setCustomerId('');
                    setIsMixed(false);
                    setMixedAmounts({ cash: 0, card: 0, transfer: 0 });
                    onClose();
                    onSaleCompleted(receipt);
                },
                onError: (errs) => {
                    const first = Object.values(errs)[0];
                    setErrorMsg(first || 'No se pudo registrar la venta.');
                },
                onFinish: () => setProcessing(false),
            },
        );
    };

    const methods = [
        { value: 'cash' as const, label: 'Efectivo', icon: Banknote },
        { value: 'card' as const, label: 'Tarjeta', icon: CreditCard },
        { value: 'transfer' as const, label: 'Transf.', icon: ArrowRightLeft },
        ...(customers.length > 0
            ? [{ value: 'credit' as const, label: 'Fiado', icon: UserCheck }]
            : []),
    ];

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-sm">
                <form onSubmit={handleCheckout} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle className="flex items-center justify-between text-xl">
                            <span>Cobrar</span>
                            <Button
                                type="button"
                                variant={isMixed ? 'default' : 'outline'}
                                size="sm"
                                onClick={() => {
                                    setIsMixed((prev) => !prev);
                                    setMixedAmounts({
                                        cash: total,
                                        card: 0,
                                        transfer: 0,
                                    });
                                }}
                                className="h-7 gap-1 px-2 text-xs"
                            >
                                <Split className="h-3.5 w-3.5" />
                                Pago Mixto
                            </Button>
                        </DialogTitle>
                    </DialogHeader>

                    {/* Total display */}
                    <div className="rounded-xl bg-muted/50 py-5 text-center">
                        <p className="text-sm text-muted-foreground">
                            Total a cobrar
                        </p>
                        <p className="text-4xl font-extrabold text-primary">
                            {formatCLP(total)}
                        </p>
                    </div>

                    {isMixed ? (
                        <div className="space-y-2.5">
                            {(
                                [
                                    {
                                        value: 'cash',
                                        label: 'Efectivo',
                                        icon: Banknote,
                                    },
                                    {
                                        value: 'card',
                                        label: 'Tarjeta',
                                        icon: CreditCard,
                                    },
                                    {
                                        value: 'transfer',
                                        label: 'Transferencia',
                                        icon: ArrowRightLeft,
                                    },
                                ] as const
                            ).map((m) => (
                                <div
                                    key={m.value}
                                    className="flex items-center gap-3"
                                >
                                    <Label
                                        htmlFor={`mixed-${m.value}`}
                                        className="flex w-28 items-center gap-1.5 text-xs font-semibold"
                                    >
                                        <m.icon className="h-4 w-4 text-muted-foreground" />
                                        {m.label}
                                    </Label>
                                    <Input
                                        id={`mixed-${m.value}`}
                                        type="number"
                                        inputMode="numeric"
                                        min={0}
                                        value={mixedAmounts[m.value] || ''}
                                        onChange={(e) =>
                                            setMixedAmounts((prev) => ({
                                                ...prev,
                                                [m.value]: Math.max(
                                                    0,
                                                    parseInt(
                                                        e.target.value,
                                                        10,
                                                    ) || 0,
                                                ),
                                            }))
                                        }
                                        onFocus={(e) => e.target.select()}
                                        className="h-10 text-right font-bold"
                                    />
                                </div>
                            ))}
                            <div
                                className={cn(
                                    'flex justify-between rounded-lg px-3 py-2 text-xs font-semibold',
                                    mixedSum === total
                                        ? 'bg-green-500/10 text-green-600 dark:text-green-400'
                                        : 'bg-destructive/10 text-destructive',
                                )}
                            >
                                <span>Suma pagos: {formatCLP(mixedSum)}</span>
                                <span>
                                    {mixedSum === total
                                        ? 'Cuadrado'
                                        : `Faltan ${formatCLP(total - mixedSum)}`}
                                </span>
                            </div>
                        </div>
                    ) : (
                        <>
                            {/* Payment method selector */}
                            <div
                                className={cn(
                                    'grid gap-2',
                                    methods.length === 4
                                        ? 'grid-cols-4'
                                        : 'grid-cols-3',
                                )}
                            >
                                {methods.map((m) => (
                                    <button
                                        key={m.value}
                                        type="button"
                                        onClick={() =>
                                            setPaymentMethod(m.value)
                                        }
                                        className={cn(
                                            'flex flex-col items-center gap-1 rounded-xl border-2 p-3 transition-all',
                                            paymentMethod === m.value
                                                ? 'border-primary bg-primary/10 text-primary'
                                                : 'border-border/50 hover:border-primary/30',
                                        )}
                                    >
                                        <m.icon className="h-6 w-6" />
                                        <span className="text-xs font-semibold">
                                            {m.label}
                                        </span>
                                    </button>
                                ))}
                            </div>

                            {paymentMethod === 'credit' && (
                                <div className="space-y-2">
                                    <Label
                                        htmlFor="pos-credit-customer"
                                        className="text-xs font-semibold"
                                    >
                                        Cliente (Cuenta Corriente) *
                                    </Label>
                                    <select
                                        id="pos-credit-customer"
                                        value={customerId}
                                        onChange={(e) =>
                                            setCustomerId(e.target.value)
                                        }
                                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                                    >
                                        <option value="">
                                            Seleccionar cliente...
                                        </option>
                                        {customers.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.name} (Disp:{' '}
                                                {formatCLP(
                                                    Math.max(
                                                        0,
                                                        c.credit_limit -
                                                            c.balance,
                                                    ),
                                                )}
                                                )
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {/* Cash input */}
                            {paymentMethod === 'cash' && (
                                <div className="space-y-3">
                                    <div>
                                        <Label
                                            htmlFor="pos-cash-received"
                                            className="text-sm text-muted-foreground"
                                        >
                                            Efectivo Recibido
                                        </Label>
                                        <Input
                                            id="pos-cash-received"
                                            type="number"
                                            inputMode="numeric"
                                            value={cashReceived || ''}
                                            onChange={(e) =>
                                                setCashReceived(
                                                    Math.max(
                                                        0,
                                                        parseInt(
                                                            e.target.value,
                                                            10,
                                                        ) || 0,
                                                    ),
                                                )
                                            }
                                            onFocus={(e) => e.target.select()}
                                            className="mt-1 h-14 text-center text-2xl font-bold"
                                        />
                                    </div>

                                    {/* Quick-cash chips */}
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setCashReceived(total)
                                            }
                                            className="flex-1 rounded-lg border border-border/60 bg-muted/30 px-2 py-2 text-xs font-semibold hover:bg-muted"
                                        >
                                            Exacto
                                        </button>
                                        {[1000, 2000, 5000, 10000, 20000].map(
                                            (amt) =>
                                                amt >= total && (
                                                    <button
                                                        key={amt}
                                                        type="button"
                                                        onClick={() =>
                                                            setCashReceived(amt)
                                                        }
                                                        className="flex-1 rounded-lg border border-border/60 bg-muted/30 px-2 py-2 text-xs font-semibold hover:bg-muted"
                                                    >
                                                        {formatCLP(amt)}
                                                    </button>
                                                ),
                                        )}
                                    </div>

                                    {cashReceived > 0 && (
                                        <div
                                            className={cn(
                                                'rounded-xl p-4 text-center transition-all',
                                                change >= 0
                                                    ? 'bg-green-500/10'
                                                    : 'bg-destructive/10',
                                            )}
                                        >
                                            <p className="text-xs text-muted-foreground">
                                                {change >= 0
                                                    ? 'Vuelto'
                                                    : 'Monto faltante'}
                                            </p>
                                            <p
                                                className={cn(
                                                    'text-3xl font-extrabold',
                                                    change >= 0
                                                        ? 'text-green-500'
                                                        : 'text-destructive',
                                                )}
                                            >
                                                {formatCLP(Math.abs(change))}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}
                        </>
                    )}

                    {errorMsg && (
                        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                            {errorMsg}
                        </p>
                    )}

                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                            className="flex-1"
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            disabled={
                                processing ||
                                isCashInsufficient ||
                                isMixedInvalid ||
                                isCreditInvalid
                            }
                            className="glow-primary flex-1 font-bold"
                        >
                            {processing ? 'Procesando...' : 'Confirmar Venta'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
