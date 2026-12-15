import {
    AlertCircle,
    CreditCard,
    Minus,
    Plus,
    ShoppingCart,
    Trash2,
    XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { formatCLP } from '@/lib/utils';
import type { SaleSession } from '@/types';
import type { PosCartItem } from '../constants';

interface CartPanelProps {
    cart: PosCartItem[];
    getItemDiscount: (
        productId: number,
        quantity: number,
        unitPrice: number,
    ) => number;
    updateQuantity: (productId: number, qty: number) => void;
    removeFromCart: (productId: number) => void;
    clearCart: () => void;
    subtotal: number;
    totalDiscount: number;
    total: number;
    activeSession: SaleSession | null;
    onCheckout: () => void;
}

function CartQuantityInput({
    quantity,
    stock,
    isBulk,
    productName,
    onCommit,
}: {
    quantity: number;
    stock: number;
    isBulk: boolean;
    productName: string;
    onCommit: (qty: number) => void;
}) {
    const [draft, setDraft] = useState(String(quantity));

    useEffect(() => {
        setDraft(String(quantity));
    }, [quantity]);

    return (
        <input
            type="text"
            inputMode={isBulk ? 'decimal' : 'numeric'}
            aria-label={`Cantidad de ${productName}`}
            value={draft}
            onChange={(e) => {
                const raw = e.target.value.replace(',', '.');

                if (isBulk) {
                    if (!/^\d*\.?\d{0,3}$/.test(raw)) {
                        return;
                    }

                    setDraft(raw);
                    const parsed = parseFloat(raw);

                    if (
                        raw !== '' &&
                        !raw.endsWith('.') &&
                        Number.isFinite(parsed) &&
                        parsed > 0
                    ) {
                        onCommit(Math.min(stock, parsed));
                    }
                } else {
                    if (!/^\d*$/.test(raw)) {
                        return;
                    }

                    setDraft(raw);
                    const parsed = parseInt(raw, 10);

                    if (raw !== '' && Number.isFinite(parsed) && parsed > 0) {
                        onCommit(Math.min(stock, parsed));
                    }
                }
            }}
            onBlur={() => {
                const parsed = isBulk ? parseFloat(draft) : parseInt(draft, 10);

                if (!Number.isFinite(parsed) || parsed <= 0) {
                    setDraft(String(quantity));
                } else {
                    const clamped = Math.min(
                        stock,
                        isBulk ? Math.round(parsed * 1000) / 1000 : parsed,
                    );
                    onCommit(clamped);
                    setDraft(String(clamped));
                }
            }}
            onFocus={(e) => e.target.select()}
            className="h-9 w-14 bg-transparent text-center text-sm font-bold outline-none"
        />
    );
}

export function CartPanel({
    cart,
    getItemDiscount,
    updateQuantity,
    removeFromCart,
    clearCart,
    subtotal,
    totalDiscount,
    total,
    activeSession,
    onCheckout,
}: CartPanelProps) {
    const totalItems = cart.reduce((s, i) => s + i.quantity, 0);

    return (
        <div className="flex h-full flex-col">
            <div className="hidden items-center gap-2 border-b border-border/50 px-5 py-4 lg:flex">
                <ShoppingCart className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-bold">Carrito</h2>
                {cart.length > 0 && (
                    <div className="ml-auto flex items-center gap-2">
                        <Badge variant="secondary">
                            {Math.round(totalItems * 1000) / 1000} items
                        </Badge>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={clearCart}
                            aria-label="Vaciar carrito"
                            title="Vaciar carrito"
                            className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                        >
                            <XCircle className="mr-1 h-3.5 w-3.5" />
                            Vaciar
                        </Button>
                    </div>
                )}
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3">
                {cart.length === 0 ? (
                    <div className="flex h-full min-h-[160px] flex-col items-center justify-center text-muted-foreground">
                        <ShoppingCart className="mb-2 h-12 w-12 opacity-20" />
                        <p className="text-sm font-medium">Carrito vacío</p>
                        <p className="text-xs">
                            Selecciona productos del catálogo
                        </p>
                    </div>
                ) : (
                    <div className="space-y-2.5">
                        {cart.map((item) => {
                            const discount = getItemDiscount(
                                item.product.id,
                                item.quantity,
                                item.unitPrice,
                            );
                            const itemTotal =
                                Math.round(item.unitPrice * item.quantity) -
                                discount;
                            const isBulk = Boolean(
                                item.product.unit_type &&
                                item.product.unit_type !== 'unit',
                            );
                            const stepDown = isBulk
                                ? item.quantity > 1
                                    ? 0.5
                                    : 0.1
                                : 1;
                            const stepUp = isBulk ? 0.5 : 1;

                            return (
                                <div
                                    key={item.product.id}
                                    className="animate-slide-in rounded-xl bg-muted/40 p-3 transition-all"
                                >
                                    <div className="mb-2 flex items-start justify-between">
                                        <div className="flex-1 pr-2">
                                            <p className="line-clamp-2 text-sm leading-tight font-semibold">
                                                {item.product.name}
                                            </p>
                                            <p className="mt-0.5 text-xs text-muted-foreground">
                                                {formatCLP(item.unitPrice)} c/
                                                {isBulk
                                                    ? item.product.unit_type
                                                    : 'u'}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                removeFromCart(item.product.id)
                                            }
                                            aria-label={`Quitar ${item.product.name}`}
                                            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center rounded-lg border border-border/50 bg-background shadow-xs">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    updateQuantity(
                                                        item.product.id,
                                                        Math.round(
                                                            (item.quantity -
                                                                stepDown) *
                                                                1000,
                                                        ) / 1000,
                                                    )
                                                }
                                                aria-label="Disminuir cantidad"
                                                className="flex h-9 w-9 items-center justify-center rounded-l-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:bg-muted/80"
                                            >
                                                <Minus className="h-3.5 w-3.5" />
                                            </button>
                                            <CartQuantityInput
                                                quantity={item.quantity}
                                                stock={item.product.stock}
                                                isBulk={isBulk}
                                                productName={item.product.name}
                                                onCommit={(qty) =>
                                                    updateQuantity(
                                                        item.product.id,
                                                        qty,
                                                    )
                                                }
                                            />
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    updateQuantity(
                                                        item.product.id,
                                                        Math.round(
                                                            (item.quantity +
                                                                stepUp) *
                                                                1000,
                                                        ) / 1000,
                                                    )
                                                }
                                                aria-label="Aumentar cantidad"
                                                className="flex h-9 w-9 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:bg-muted/80"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                        <div className="text-right">
                                            {discount > 0 && (
                                                <p className="text-xs font-medium text-green-500">
                                                    -{formatCLP(discount)}
                                                </p>
                                            )}
                                            <p className="text-sm font-bold">
                                                {formatCLP(itemTotal)}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            <div className="border-t border-border/50 bg-card px-4 py-3 sm:px-5 sm:py-4">
                <div className="mb-1.5 flex justify-between text-xs sm:text-sm">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span>{formatCLP(subtotal)}</span>
                </div>
                {totalDiscount > 0 && (
                    <div className="mb-1.5 flex justify-between text-xs font-medium text-green-500 sm:text-sm">
                        <span>Descuentos</span>
                        <span>-{formatCLP(totalDiscount)}</span>
                    </div>
                )}
                <Separator className="my-2" />
                <div className="mb-3 flex justify-between text-lg font-bold sm:text-xl">
                    <span>Total</span>
                    <span className="text-primary">{formatCLP(total)}</span>
                </div>
                <Button
                    className="glow-primary h-12 w-full text-base font-bold"
                    size="lg"
                    disabled={cart.length === 0 || !activeSession}
                    onClick={onCheckout}
                    id="pos-checkout-btn"
                >
                    <CreditCard className="mr-2 h-5 w-5" />
                    Cobrar {formatCLP(total)} (F4)
                </Button>
                {!activeSession && (
                    <p className="mt-2 flex items-center justify-center gap-1 text-xs text-destructive">
                        <AlertCircle className="h-3.5 w-3.5" />
                        Inicia una sesión de caja primero
                    </p>
                )}
            </div>
        </div>
    );
}
