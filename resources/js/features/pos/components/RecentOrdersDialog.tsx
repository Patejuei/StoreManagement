import { router } from '@inertiajs/react';
import { Ban, Printer, Receipt } from 'lucide-react';
import { useState } from 'react';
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
import { Input } from '@/components/ui/input';
import { formatCLP } from '@/lib/utils';
import type { SaleOrder } from '@/types';
import type { PosReceiptData } from '../constants';

export function RecentOrdersDialog({
    open,
    onClose,
    orders,
    canCancel,
    tenantPrefix,
    onReprint,
}: {
    open: boolean;
    onClose: () => void;
    orders: SaleOrder[];
    canCancel: boolean;
    tenantPrefix: string;
    onReprint: (receipt: PosReceiptData) => void;
}) {
    const [cancellingOrder, setCancellingOrder] = useState<SaleOrder | null>(
        null,
    );
    const [reason, setReason] = useState('');
    const [processing, setProcessing] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const handleReprint = (order: SaleOrder) => {
        const primaryMethod = order.payments?.[0]?.payment_method ?? 'cash';
        onReprint({
            date: new Date(order.sale_date).toLocaleString('es-CL'),
            paymentMethod: primaryMethod,
            payments: order.payments?.map((p) => ({
                payment_method: p.payment_method,
                amount: p.amount,
            })),
            items: (order.items ?? []).map((item) => ({
                name: item.product?.name ?? `Producto #${item.product_id}`,
                quantity: item.quantity,
                unitPrice: item.unit_price,
                discount: item.discount,
                total: item.total,
            })),
            subtotal: order.subtotal,
            totalDiscount: order.discount_total,
            total: order.total,
        });
        onClose();
    };

    const handleCancelOrder = (e: React.FormEvent) => {
        e.preventDefault();

        if (!cancellingOrder || !reason.trim() || processing) {
            return;
        }

        setProcessing(true);
        setErrorMsg(null);

        router.post(
            `${tenantPrefix}/pos/orders/${cancellingOrder.id}/cancel`,
            { reason: reason.trim() },
            {
                onSuccess: () => {
                    setCancellingOrder(null);
                    setReason('');
                },
                onError: (errs) => {
                    const first = Object.values(errs)[0];
                    setErrorMsg(first || 'No se pudo anular la boleta.');
                },
                onFinish: () => setProcessing(false),
            },
        );
    };

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Receipt className="h-5 w-5 text-primary" />
                        Últimas Boletas
                    </DialogTitle>
                    <DialogDescription>
                        Reimprime comprobantes o anula ventas recientes
                        (revierte stock y caja).
                    </DialogDescription>
                </DialogHeader>

                {cancellingOrder ? (
                    <form
                        onSubmit={handleCancelOrder}
                        className="space-y-4 py-2"
                    >
                        <p className="text-sm">
                            Vas a anular la boleta{' '}
                            <span className="font-mono font-bold">
                                {cancellingOrder.receipt_number}
                            </span>{' '}
                            por{' '}
                            <span className="font-bold">
                                {formatCLP(cancellingOrder.total)}
                            </span>
                            .
                        </p>
                        <Input
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="Motivo de la anulación (obligatorio)..."
                            autoFocus
                        />
                        {errorMsg && (
                            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                                {errorMsg}
                            </p>
                        )}
                        <DialogFooter className="gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => {
                                    setCancellingOrder(null);
                                    setReason('');
                                }}
                            >
                                Volver
                            </Button>
                            <Button
                                type="submit"
                                variant="destructive"
                                disabled={processing || !reason.trim()}
                            >
                                {processing
                                    ? 'Anulando...'
                                    : 'Confirmar Anulación'}
                            </Button>
                        </DialogFooter>
                    </form>
                ) : orders.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                        No hay boletas registradas aún.
                    </p>
                ) : (
                    <div className="max-h-[60dvh] space-y-2 overflow-y-auto pr-1">
                        {orders.map((order) => (
                            <div
                                key={order.id}
                                className="flex items-center justify-between gap-3 rounded-xl border border-border/50 bg-muted/20 p-3"
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                        <span className="font-mono text-sm font-bold">
                                            {order.receipt_number}
                                        </span>
                                        <Badge
                                            variant={
                                                order.status === 'completed'
                                                    ? 'secondary'
                                                    : 'destructive'
                                            }
                                            className="text-[10px]"
                                        >
                                            {order.status === 'completed'
                                                ? 'Emitida'
                                                : 'Anulada'}
                                        </Badge>
                                    </div>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                        {new Date(
                                            order.sale_date,
                                        ).toLocaleString('es-CL')}{' '}
                                        · {order.user?.name ?? 'Cajero'}
                                    </p>
                                </div>
                                <div className="text-right">
                                    <p className="text-sm font-bold text-primary">
                                        {formatCLP(order.total)}
                                    </p>
                                    <div className="mt-1 flex justify-end gap-1">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => handleReprint(order)}
                                            aria-label={`Reimprimir ${order.receipt_number}`}
                                            className="h-7 px-2 text-xs"
                                        >
                                            <Printer className="h-3.5 w-3.5" />
                                        </Button>
                                        {canCancel &&
                                            order.status === 'completed' && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() =>
                                                        setCancellingOrder(
                                                            order,
                                                        )
                                                    }
                                                    aria-label={`Anular ${order.receipt_number}`}
                                                    className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10"
                                                >
                                                    <Ban className="h-3.5 w-3.5" />
                                                </Button>
                                            )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
