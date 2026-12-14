import { Head, usePage } from '@inertiajs/react';
import {
    ArrowLeftRight,
    Camera,
    CreditCard,
    LogOut,
    Package,
    PackagePlus,
    Receipt,
    Search,
    ShoppingCart,
    X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarcodeScannerModal } from '@/components/barcode-scanner-modal';
import { QuickProductModal } from '@/components/quick-product-modal';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { CartPanel } from '@/features/pos/components/CartPanel';
import { CashMovementDialog } from '@/features/pos/components/CashMovementDialog';
import { CheckoutDialog } from '@/features/pos/components/CheckoutDialog';
import { ReceiptDialog } from '@/features/pos/components/ReceiptDialog';
import { RecentOrdersDialog } from '@/features/pos/components/RecentOrdersDialog';
import { EndSessionDialog, StartSessionDialog } from '@/features/pos/components/SessionDialogs';
import type { PosCartItem, PosReceiptData } from '@/features/pos/constants';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn, formatCLP } from '@/lib/utils';
import type { CashMovement, Customer, Product, ProductSale, SaleOrder, SaleSession, SharedData } from '@/types';

interface Props {
    products: Product[];
    customers?: Customer[];
    activeSession: SaleSession | null;
    cashMovements?: CashMovement[];
    recentOrders?: SaleOrder[];
    activeOffers: ProductSale[];
}

export default function POS({
    products,
    customers = [],
    activeSession,
    cashMovements = [],
    recentOrders = [],
    activeOffers,
}: Props) {
    const { current_tenant, name: storeName, auth } = usePage<SharedData>().props;
    const canCancelOrders =
        Boolean(auth.user?.is_super_admin) ||
        auth.user?.role === 'owner' ||
        auth.user?.role === 'manager' ||
        !auth.user?.role;
    const tenantPrefix = current_tenant ? `/${current_tenant}` : '/default';
    const cartStorageKey = `pos_cart_${current_tenant || 'default'}`;

    const [showStartSession, setShowStartSession] = useState(!activeSession);
    const [showEndSession, setShowEndSession] = useState(false);
    const [showCashMovement, setShowCashMovement] = useState(false);
    const [showRecentOrders, setShowRecentOrders] = useState(false);
    const [showCheckout, setShowCheckout] = useState(false);
    const [showMobileCart, setShowMobileCart] = useState(false);
    const [showScanner, setShowScanner] = useState(false);
    const [quickRegisterSku, setQuickRegisterSku] = useState<string | null>(null);
    const [receipt, setReceipt] = useState<PosReceiptData | null>(null);
    const [search, setSearch] = useState('');
    const [cart, setCart] = useState<PosCartItem[]>(() => {
        if (typeof window === 'undefined') return [];
        try {
            const raw = window.localStorage.getItem(cartStorageKey);
            return raw ? (JSON.parse(raw) as PosCartItem[]) : [];
        } catch {
            return [];
        }
    });

    const searchRef = useRef<HTMLInputElement>(null);
    const hidBufferRef = useRef<{ buffer: string; lastTime: number }>({ buffer: '', lastTime: 0 });
    const isMobile = useIsMobile();

    // Sync cart to localStorage
    useEffect(() => {
        try {
            if (cart.length === 0) {
                window.localStorage.removeItem(cartStorageKey);
            } else {
                window.localStorage.setItem(cartStorageKey, JSON.stringify(cart));
            }
        } catch {
            // Ignore storage quota errors
        }
    }, [cart, cartStorageKey]);

    // Precompute product IDs that have an active offer
    const offerProductIds = useMemo(() => {
        const ids = new Set<number>();
        for (const offer of activeOffers) {
            for (const rule of offer.rules || []) {
                ids.add(rule.product_id);
            }
        }
        return ids;
    }, [activeOffers]);

    // Filter products by search
    const filteredProducts = useMemo(() => {
        if (!search.trim()) return products;
        const q = search.toLowerCase().trim();
        return products.filter(
            (p) =>
                p.name.toLowerCase().includes(q) ||
                (p.sku && p.sku.toLowerCase().includes(q)) ||
                (p.brand && p.brand.toLowerCase().includes(q)),
        );
    }, [products, search]);

    // Cart operations
    const addToCart = useCallback((product: Product, quantityToAdd = 1) => {
        if (product.stock <= 0) return;
        setCart((prev) => {
            const existing = prev.find((item) => item.product.id === product.id);
            if (existing) {
                const targetQty = Math.min(product.stock, existing.quantity + quantityToAdd);
                return prev.map((item) =>
                    item.product.id === product.id ? { ...item, quantity: targetQty } : item,
                );
            }
            const initialQty = Math.min(product.stock, Math.max(1, quantityToAdd));
            return [...prev, { product, quantity: initialQty, unitPrice: product.price }];
        });
    }, []);

    const removeFromCart = useCallback((productId: number) => {
        setCart((prev) => prev.filter((item) => item.product.id !== productId));
    }, []);

    const clearCart = useCallback(() => {
        setCart([]);
    }, []);

    const updateQuantity = useCallback(
        (productId: number, qty: number) => {
            if (qty <= 0) {
                removeFromCart(productId);
                return;
            }
            setCart((prev) =>
                prev.map((item) =>
                    item.product.id === productId
                        ? { ...item, quantity: Math.min(qty, item.product.stock) }
                        : item,
                ),
            );
        },
        [removeFromCart],
    );

    const handleBarcodeScanned = useCallback(
        (code: string) => {
            const cleanCode = code.trim();
            if (!cleanCode) return;

            const match = products.find(
                (p) =>
                    (p.sku && p.sku.toLowerCase() === cleanCode.toLowerCase()) ||
                    p.name.toLowerCase() === cleanCode.toLowerCase(),
            );

            if (match) {
                if (match.stock > 0) {
                    addToCart(match, 1);
                }
            } else {
                setQuickRegisterSku(cleanCode);
            }
        },
        [products, addToCart],
    );

    // Keyboard shortcuts (F2 search, F4 checkout, Esc clear) + USB HID scanner listener
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'F2') {
                e.preventDefault();
                searchRef.current?.focus();
                searchRef.current?.select();
                return;
            }

            if (e.key === 'F4') {
                e.preventDefault();
                if (cart.length > 0 && activeSession && !showCheckout && !quickRegisterSku) {
                    setShowCheckout(true);
                }
                return;
            }

            if (e.key === 'Escape' && document.activeElement === searchRef.current && search) {
                setSearch('');
                return;
            }

            // Global USB HID barcode scanner detection when focus is NOT in an input/textarea
            const target = e.target as HTMLElement | null;
            const isTypingInInput =
                target &&
                (target.tagName === 'INPUT' ||
                    target.tagName === 'TEXTAREA' ||
                    target.isContentEditable);

            if (isTypingInInput || showCheckout || showEndSession || showStartSession || quickRegisterSku) {
                return;
            }

            const now = Date.now();
            if (e.key === 'Enter') {
                if (hidBufferRef.current.buffer.length >= 3 && now - hidBufferRef.current.lastTime < 150) {
                    e.preventDefault();
                    const scanned = hidBufferRef.current.buffer;
                    hidBufferRef.current.buffer = '';
                    handleBarcodeScanned(scanned);
                } else {
                    hidBufferRef.current.buffer = '';
                }
                return;
            }

            if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                if (now - hidBufferRef.current.lastTime > 120) {
                    hidBufferRef.current.buffer = e.key;
                } else {
                    hidBufferRef.current.buffer += e.key;
                }
                hidBufferRef.current.lastTime = now;
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [
        cart.length,
        activeSession,
        showCheckout,
        showEndSession,
        showStartSession,
        quickRegisterSku,
        search,
        handleBarcodeScanned,
    ]);

    const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            const query = search.trim();
            if (!query) return;

            const exactMatch = products.find(
                (p) =>
                    (p.sku && p.sku.toLowerCase() === query.toLowerCase()) ||
                    p.name.toLowerCase() === query.toLowerCase(),
            );

            if (exactMatch) {
                if (exactMatch.stock > 0) {
                    addToCart(exactMatch);
                    setSearch('');
                }
            } else {
                setQuickRegisterSku(query);
            }
        }
    };

    const getItemDiscount = useCallback(
        (productId: number, quantity: number, unitPrice: number): number => {
            let bestDiscount = 0;
            const itemSub = Math.round(unitPrice * quantity);
            for (const offer of activeOffers) {
                for (const rule of offer.rules || []) {
                    if (rule.product_id === productId && quantity >= rule.minimal_quantity) {
                        const discount =
                            rule.offer_type === 'percentage'
                                ? Math.floor((itemSub * rule.discount_value) / 100)
                                : Math.floor(rule.discount_value * quantity);
                        if (discount > bestDiscount) bestDiscount = discount;
                    }
                }
            }
            return Math.min(bestDiscount, itemSub);
        },
        [activeOffers],
    );

    const subtotal = cart.reduce(
        (sum, item) => sum + Math.round(item.unitPrice * item.quantity),
        0,
    );
    const totalDiscount = cart.reduce(
        (sum, item) => sum + getItemDiscount(item.product.id, item.quantity, item.unitPrice),
        0,
    );
    const total = Math.max(0, subtotal - totalDiscount);

    return (
        <>
            <Head title="Punto de Venta" />

            <div className="flex flex-col gap-4 p-3 pb-28 sm:p-4 lg:h-[calc(100dvh-4rem)] lg:flex-row lg:pb-4">
                {/* ═══════ LEFT PANEL — Product Search & Grid ═══════ */}
                <div className="flex flex-1 flex-col gap-4 rounded-2xl border border-border/50 bg-card p-3 shadow-sm sm:p-5 lg:overflow-hidden">
                    {/* Search Bar with Camera Scanner Button */}
                    <div className="flex items-center gap-2">
                        <div className="neo-focus relative flex-1 rounded-xl border border-border/50 bg-background">
                            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                            <input
                                ref={searchRef}
                                type="search"
                                enterKeyHint="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                onKeyDown={handleSearchKeyDown}
                                placeholder="Escanear código o buscar producto (F2)..."
                                className="h-12 w-full rounded-xl bg-transparent pl-12 pr-12 text-base outline-none placeholder:text-muted-foreground/60 sm:h-14 sm:text-lg"
                                autoFocus={!isMobile}
                                id="pos-search-input"
                            />
                            {search && (
                                <button
                                    type="button"
                                    aria-label="Limpiar búsqueda"
                                    onClick={() => {
                                        setSearch('');
                                        searchRef.current?.focus();
                                    }}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            )}
                        </div>

                        <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            onClick={() => setShowScanner(true)}
                            className="h-12 w-12 shrink-0 rounded-xl border-border/60 text-primary shadow-xs transition-colors hover:border-primary/50 hover:bg-primary/10 sm:h-14 sm:w-14"
                            title="Escanear código de barras con la cámara"
                            aria-label="Escanear código de barras con la cámara"
                        >
                            <Camera className="h-5 w-5 sm:h-6 sm:w-6" />
                        </Button>
                    </div>

                    {/* Product grid */}
                    <div className="flex-1 pr-0 lg:overflow-y-auto lg:pr-1">
                        {filteredProducts.length === 0 ? (
                            <div className="flex h-full min-h-[260px] flex-col items-center justify-center p-4 text-center text-muted-foreground">
                                <Package className="mb-3 h-16 w-16 opacity-30" />
                                <p className="text-lg font-medium">No se encontraron productos</p>
                                <p className="mt-1 text-sm">Intenta con otro término de búsqueda</p>
                                {search.trim().length > 0 && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setQuickRegisterSku(search.trim())}
                                        className="mt-4 gap-2 border-primary/50 text-primary transition-colors hover:bg-primary/10"
                                    >
                                        <PackagePlus className="h-4 w-4" />
                                        Registrar &quot;{search.trim()}&quot; como nuevo producto
                                    </Button>
                                )}
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4 2xl:grid-cols-5">
                                {filteredProducts.map((product) => (
                                    <button
                                        key={product.id}
                                        type="button"
                                        onClick={() => addToCart(product)}
                                        disabled={product.stock <= 0}
                                        className={cn(
                                            'card-hover group relative flex flex-col rounded-xl border border-border/40 bg-card p-2.5 text-left transition-all sm:p-3.5',
                                            product.stock <= 0
                                                ? 'cursor-not-allowed opacity-50'
                                                : 'hover:border-primary/40 hover:shadow-md active:scale-[0.98]',
                                        )}
                                        id={`product-card-${product.id}`}
                                    >
                                        <div className="relative mb-2 flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-border/30 bg-muted/50">
                                            {product.image_url || product.image ? (
                                                <img
                                                    src={product.image_url || `/storage/${product.image}`}
                                                    alt={product.name}
                                                    loading="lazy"
                                                    className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                                    onError={(e) => {
                                                        (e.currentTarget as HTMLElement).style.display = 'none';
                                                    }}
                                                />
                                            ) : (
                                                <Package className="h-8 w-8 text-muted-foreground/40 sm:h-10 sm:w-10" />
                                            )}
                                        </div>

                                        <p className="line-clamp-2 text-xs font-semibold leading-tight sm:text-sm">
                                            {product.name}
                                        </p>
                                        {product.sku && (
                                            <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground sm:text-xs">
                                                {product.sku}
                                            </p>
                                        )}
                                        <div className="mt-auto flex flex-col justify-between pt-1.5 sm:flex-row sm:items-end sm:pt-2">
                                            <span className="text-base font-bold text-primary sm:text-lg">
                                                {formatCLP(product.price)}
                                            </span>
                                            <span
                                                className={cn(
                                                    'text-[10px] font-medium sm:text-xs',
                                                    product.stock <= product.critical_stock
                                                        ? 'stock-critical'
                                                        : product.stock <= product.critical_stock * 3
                                                          ? 'stock-low'
                                                          : 'stock-ok',
                                                )}
                                            >
                                                Stock: {product.stock}
                                            </span>
                                        </div>

                                        {offerProductIds.has(product.id) && (
                                            <div className="absolute right-1 top-1 rounded-full bg-primary px-1.5 py-0.5 text-[9px] font-bold text-primary-foreground shadow-sm sm:text-[10px]">
                                                OFERTA
                                            </div>
                                        )}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Session status bar */}
                    {activeSession ? (
                        <div className="flex flex-col gap-2 rounded-xl bg-muted/50 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:text-sm">
                            <span className="text-muted-foreground">
                                Sesión activa:{' '}
                                <span className="font-medium text-foreground">
                                    {new Date(activeSession.start_date).toLocaleTimeString('es-CL', {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                    })}
                                </span>
                            </span>
                            <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                                <span className="text-muted-foreground">
                                    Ventas:{' '}
                                    <span className="font-semibold text-primary">
                                        {formatCLP(activeSession.total_sales)}
                                    </span>
                                </span>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setShowRecentOrders(true)}
                                    className="h-8"
                                >
                                    <Receipt className="mr-1 h-3.5 w-3.5" />
                                    Boletas
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setShowCashMovement(true)}
                                    className="h-8"
                                >
                                    <ArrowLeftRight className="mr-1 h-3.5 w-3.5" />
                                    Mov. Caja
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setShowEndSession(true)}
                                    className="h-8"
                                >
                                    <LogOut className="mr-1 h-3.5 w-3.5" />
                                    Cerrar Caja
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex items-center justify-between rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs sm:text-sm">
                            <span className="font-medium text-destructive">
                                No hay una sesión de caja abierta.
                            </span>
                            <Button
                                size="sm"
                                onClick={() => setShowStartSession(true)}
                                className="h-8"
                            >
                                Abrir Caja
                            </Button>
                        </div>
                    )}
                </div>

                {/* ═══════ RIGHT PANEL — Desktop Cart ═══════ */}
                <div className="hidden w-[340px] flex-col rounded-2xl border border-border/50 bg-card shadow-sm lg:flex xl:w-[380px]">
                    <CartPanel
                        cart={cart}
                        getItemDiscount={getItemDiscount}
                        updateQuantity={updateQuantity}
                        removeFromCart={removeFromCart}
                        clearCart={clearCart}
                        subtotal={subtotal}
                        totalDiscount={totalDiscount}
                        total={total}
                        activeSession={activeSession}
                        onCheckout={() => setShowCheckout(true)}
                    />
                </div>
            </div>

            {/* ═══════ MOBILE STICKY BOTTOM BAR ═══════ */}
            <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-card/95 px-4 py-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lg backdrop-blur-md lg:hidden">
                <div className="flex items-center justify-between gap-3">
                    <button
                        type="button"
                        onClick={() => setShowMobileCart(true)}
                        className="flex flex-1 items-center gap-2.5 rounded-xl border border-border/50 bg-muted/40 px-3 py-2 text-left"
                    >
                        <div className="relative">
                            <ShoppingCart className="h-5 w-5 text-primary" />
                            {cart.length > 0 && (
                                <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                                    {cart.reduce((s, i) => s + i.quantity, 0)}
                                </span>
                            )}
                        </div>
                        <div className="min-w-0">
                            <p className="text-[11px] leading-tight text-muted-foreground">
                                Total orden
                            </p>
                            <p className="text-base font-bold leading-tight text-primary">
                                {formatCLP(total)}
                            </p>
                        </div>
                    </button>

                    <Button
                        size="lg"
                        disabled={cart.length === 0 || !activeSession}
                        onClick={() => setShowCheckout(true)}
                        className="glow-primary h-12 shrink-0 px-6 text-sm font-bold"
                    >
                        <CreditCard className="mr-1.5 h-4 w-4" />
                        Cobrar
                    </Button>
                </div>
            </div>

            {/* ═══════ MOBILE CART SHEET ═══════ */}
            <Sheet open={showMobileCart} onOpenChange={setShowMobileCart}>
                <SheetContent side="bottom" className="flex h-[85dvh] flex-col rounded-t-2xl p-0">
                    <SheetHeader className="border-b border-border/50 px-4 py-3">
                        <SheetTitle className="flex items-center gap-2 text-base">
                            <ShoppingCart className="h-5 w-5 text-primary" />
                            Carrito de Compras ({cart.reduce((s, i) => s + i.quantity, 0)})
                        </SheetTitle>
                    </SheetHeader>
                    <div className="flex flex-1 flex-col overflow-hidden">
                        <CartPanel
                            cart={cart}
                            getItemDiscount={getItemDiscount}
                            updateQuantity={updateQuantity}
                            removeFromCart={removeFromCart}
                            clearCart={clearCart}
                            subtotal={subtotal}
                            totalDiscount={totalDiscount}
                            total={total}
                            activeSession={activeSession}
                            onCheckout={() => {
                                setShowMobileCart(false);
                                setShowCheckout(true);
                            }}
                        />
                    </div>
                </SheetContent>
            </Sheet>

            {/* ═══════ DIALOGS ═══════ */}
            <StartSessionDialog
                open={showStartSession && !activeSession}
                onClose={() => setShowStartSession(false)}
                tenantPrefix={tenantPrefix}
            />

            <EndSessionDialog
                open={showEndSession}
                onClose={() => setShowEndSession(false)}
                session={activeSession}
                cashMovements={cashMovements}
                tenantPrefix={tenantPrefix}
            />

            <CashMovementDialog
                open={showCashMovement}
                onClose={() => setShowCashMovement(false)}
                sessionId={activeSession?.id}
                movements={cashMovements}
                tenantPrefix={tenantPrefix}
            />

            <RecentOrdersDialog
                open={showRecentOrders}
                onClose={() => setShowRecentOrders(false)}
                orders={recentOrders}
                canCancel={canCancelOrders}
                tenantPrefix={tenantPrefix}
                onReprint={(reprintReceipt) => setReceipt(reprintReceipt)}
            />

            <CheckoutDialog
                open={showCheckout}
                onClose={() => setShowCheckout(false)}
                subtotal={subtotal}
                totalDiscount={totalDiscount}
                total={total}
                sessionId={activeSession?.id}
                cart={cart}
                customers={customers}
                getItemDiscount={getItemDiscount}
                tenantPrefix={tenantPrefix}
                onSaleCompleted={(newReceipt) => {
                    clearCart();
                    setReceipt(newReceipt);
                }}
            />

            <ReceiptDialog
                receipt={receipt}
                storeName={storeName}
                onClose={() => setReceipt(null)}
            />

            <BarcodeScannerModal
                open={showScanner}
                onClose={() => setShowScanner(false)}
                onScan={handleBarcodeScanned}
            />

            <QuickProductModal
                open={!!quickRegisterSku}
                onClose={() => setQuickRegisterSku(null)}
                sku={quickRegisterSku || ''}
                tenantPrefix={tenantPrefix}
                onSuccess={(newProduct, initialQuantity) => {
                    addToCart(newProduct, initialQuantity);
                    setSearch('');
                }}
            />
        </>
    );
}

POS.layout = {
    breadcrumbs: [{ title: 'Punto de Venta', href: '/pos' }],
};
