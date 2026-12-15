import { CheckCircle2, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { formatCLP } from '@/lib/utils';
import type { PosReceiptData } from '../constants';

const METHOD_LABELS: Record<PosReceiptData['paymentMethod'], string> = {
    cash: 'Efectivo',
    card: 'Tarjeta',
    transfer: 'Transferencia',
    credit: 'Fiado / Crédito',
};

export function ReceiptDialog({
    receipt,
    storeName,
    onClose,
}: {
    receipt: PosReceiptData | null;
    storeName?: string;
    onClose: () => void;
}) {
    if (!receipt) {
        return null;
    }

    return (
        <Dialog
            open={!!receipt}
            onOpenChange={(isOpen) => !isOpen && onClose()}
        >
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-lg text-green-600 dark:text-green-400">
                        <CheckCircle2 className="h-5 w-5" />
                        Venta Exitosa
                    </DialogTitle>
                </DialogHeader>

                <div
                    id="pos-receipt-print"
                    className="rounded-xl border border-border/60 bg-muted/20 p-4 font-mono text-xs"
                >
                    <div className="mb-3 text-center">
                        <p className="text-sm font-bold uppercase">
                            {storeName || 'Comprobante de Venta'}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                            {receipt.date}
                        </p>
                        {receipt.payments && receipt.payments.length > 1 ? (
                            <p className="text-[11px] text-muted-foreground">
                                Pago:{' '}
                                {receipt.payments
                                    .map(
                                        (p) =>
                                            `${METHOD_LABELS[p.payment_method]} ${formatCLP(p.amount)}`,
                                    )
                                    .join(' + ')}
                            </p>
                        ) : (
                            <p className="text-[11px] text-muted-foreground">
                                Pago: {METHOD_LABELS[receipt.paymentMethod]}
                            </p>
                        )}
                    </div>

                    <Separator className="my-2 border-dashed" />

                    <div className="space-y-1.5">
                        {receipt.items.map((item, idx) => (
                            <div
                                key={idx}
                                className="flex justify-between gap-2"
                            >
                                <span className="flex-1 truncate">
                                    {item.quantity}x {item.name}
                                </span>
                                <span className="shrink-0 font-semibold">
                                    {formatCLP(item.total)}
                                </span>
                            </div>
                        ))}
                    </div>

                    <Separator className="my-2 border-dashed" />

                    <div className="space-y-1">
                        <div className="flex justify-between">
                            <span>Subtotal</span>
                            <span>{formatCLP(receipt.subtotal)}</span>
                        </div>
                        {receipt.totalDiscount > 0 && (
                            <div className="flex justify-between text-green-600 dark:text-green-400">
                                <span>Descuentos</span>
                                <span>-{formatCLP(receipt.totalDiscount)}</span>
                            </div>
                        )}
                        <div className="flex justify-between text-sm font-bold">
                            <span>TOTAL</span>
                            <span>{formatCLP(receipt.total)}</span>
                        </div>
                        {receipt.cashReceived !== undefined && (
                            <>
                                <div className="flex justify-between text-muted-foreground">
                                    <span>Recibido</span>
                                    <span>
                                        {formatCLP(receipt.cashReceived)}
                                    </span>
                                </div>
                                <div className="flex justify-between font-semibold">
                                    <span>Vuelto</span>
                                    <span>
                                        {formatCLP(receipt.change ?? 0)}
                                    </span>
                                </div>
                            </>
                        )}
                    </div>

                    <p className="mt-4 text-center text-[10px] text-muted-foreground">
                        ¡Gracias por su compra!
                    </p>
                </div>

                <DialogFooter className="gap-2 sm:gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => window.print()}
                        className="flex-1 gap-2"
                    >
                        <Printer className="h-4 w-4" />
                        Imprimir Ticket
                    </Button>
                    <Button type="button" onClick={onClose} className="flex-1">
                        Nueva Venta
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
