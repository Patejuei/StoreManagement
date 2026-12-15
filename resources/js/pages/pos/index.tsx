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
import {
    lazy,
    Suspense,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { Button } from '@/components/ui/button';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { CartPanel } from '@/features/pos/components/CartPanel';
import type { PosCartItem, PosReceiptData } from '@/features/pos/constants';
import { useIsDesktopLg, useIsMobile } from '@/hooks/use-mobile';
import { cn, formatCLP } from '@/lib/utils';
import type {
    CashMovement,
    Customer,
    Product,
    ProductSale,
    SaleOrder,
    SaleSession,
    SharedData,
} from '@/types';

const BarcodeScannerModal = lazy(() =>
    import('@/components/barcode-scanner-modal').then((m) => ({
        default: m.BarcodeScannerModal,
    })),
);
const QuickProductModal = lazy(() =>
    import('@/components/quick-product-modal').then((m) => ({
        default: m.QuickProductModal,
    })),
);
const CashMovementDialog = lazy(() =>
    import('@/features/pos/components/CashMovementDialog').then((m) => ({
        default: m.CashMovementDialog,
    })),
);
const CheckoutDialog = lazy(() =>
    import('@/features/pos/components/CheckoutDialog').then((m) => ({
        default: m.CheckoutDialog,
    })),
);
const ReceiptDialog = lazy(() =>
    import('@/features/pos/components/ReceiptDialog').then((m) => ({
        default: m.ReceiptDialog,
    })),
);
const RecentOrdersDialog = lazy(() =>
    import('@/features/pos/components/RecentOrdersDialog').then((m) => ({
        default: m.RecentOrdersDialog,
    })),
);
const StartSessionDialog = lazy(() =>
    import('@/features/pos/components/SessionDialogs').then((m) => ({
        default: m.StartSessionDialog,
    })),
);
const EndSessionDialog = lazy(() =>
    import('@/features/pos/components/SessionDialogs').then((m) => ({
        default: m.EndSessionDialog,
    })),
);

interface Props {
    products: Product[];
    customers?: Customer[];
    activeSession: SaleSession | null;
    cashMovements?: CashMovement[];
    recentOrders?: SaleOrder[];
    activeOffers: ProductSale[];
}

interface StoredCartEntry {
    productId: number;
    quantity: number;
}

const VISIBLE_PRODUCTS_STEP = 48;

function readCartEntriesFromStorage(storageKey: string): StoredCartEntry[] {
    if (typeof window === 'undefined') {
        return [];
    }

    try {
        const raw = window.localStorage.getItem(storageKey);

        if (!raw) {
            return [];
        }

        const parsed = JSON.parse(raw) as Array<StoredCartEntry | PosCartItem>;
        const entries: StoredCartEntry[] = [];

        for (const entry of parsed) {
            const productId =
                'productId' in entry ? entry.productId : entry.product?.id;
            const quantity = Number(entry.quantity);

            if (!productId || !Number.isFinite(quantity) || quantity <= 0) {
                continue;
            }

            entries.push({ productId, quantity });
        }

        return entries;
    } catch {
        return [];
    }
}

export default function POS({
    products,
    customers = [],
    activeSession,
    cashMovements = [],
    recentOrders = [],
    activeOffers,
}: Props) {
    const {
        current_tenant,
        name: storeName,
        auth,
    } = usePage<SharedData>().props;
    const isOwnerOrManager =
        Boolean(auth.user?.is_super_admin) ||
        auth.user?.role === 'owner' ||
        auth.user?.role === 'manager';
    const tenantPrefix = current_tenant ? `/${current_tenant}` : '/default';
    const cartStorageKey = `pos_cart_${current_tenant || 'default'}`;

    const [showStartSession, setShowStartSession] = useState(!activeSession);
    const [showEndSession, setShowEndSession] = useState(false);
    const [showCashMovement, setShowCashMovement] = useState(false);
    const [showRecentOrders, setShowRecentOrders] = useState(false);
    const [showCheckout, setShowCheckout] = useState(false);
    const [showMobileCart, setShowMobileCart] = useState(false);
    const [showScanner, setShowScanner] = useState(false);
    const [quickRegisterSku, setQuickRegisterSku] = useState<string | null>(
        null,
    );
    const [receipt, setReceipt] = useState<PosReceiptData | null>(null);
    const [search, setSearch] = useState('');
    const [visibleLimit, setVisibleLimit] = useState(VISIBLE_PRODUCTS_STEP);
    const [cartEntries, setCartEntries] = useState<StoredCartEntry[]>(() =>
        readCartEntriesFromStorage(cartStorageKey),
    );

    const searchRef = useRef<HTMLInputElement>(null);
    const hidBufferRef = useRef<{ buffer: string; lastTime: number }>({
        buffer: '',
        lastTime: 0,
    });
    const isMobile = useIsMobile();
    const isDesktopLg = useIsDesktopLg();

    const productMap = useMemo(
        () => new Map(products.map((p) => [p.id, p])),
        [products],
    );

    const cart = useMemo<PosCartItem[]>(() => {
        const resolved: PosCartItem[] = [];

        for (const entry of cartEntries) {
            const fresh = productMap.get(entry.productId);

            if (!fresh || fresh.stock <= 0) {
                continue;
            }

            resolved.push({
                product: fresh,
                quantity: Math.min(entry.quantity, fresh.stock),
                unitPrice: fresh.price,
            });
        }

        return resolved;
    }, [cartEntries, productMap]);

    // Persist minimal { productId, quantity } entries to localStorage
    useEffect(() => {
        try {
            if (cartEntries.length === 0) {
                window.localStorage.removeItem(cartStorageKey);
            } else {
                window.localStorage.setItem(
                    cartStorageKey,
                    JSON.stringify(cartEntries),
                );
            }
        } catch {
            // Ignore storage quota errors
        }
    }, [cartEntries, cartStorageKey]);

    const offerProductIds = useMemo(() => {
        const ids = new Set<number>();

        for (const offer of activeOffers) {
            for (const rule of offer.rules || []) {
                ids.add(rule.product_id);
            }
        }

        return ids;
    }, [activeOffers]);

    const filteredProducts = useMemo(() => {
        const q = search.toLowerCase().trim();

        if (!q) {
            return products;
        }

        return products.filter(
            (p) =>
                p.name.toLowerCase().includes(q) ||
                (p.sku && p.sku.toLowerCase().includes(q)) ||
                (p.brand && p.brand.toLowerCase().includes(q)),
        );
    }, [products, search]);

    const visibleProducts = useMemo(
        () => filteredProducts.slice(0, visibleLimit),
        [filteredProducts, visibleLimit],
    );

    const addToCart = useCallback((product: Product, quantityToAdd = 1) => {
        if (product.stock <= 0) {
            return;
        }

        setCartEntries((prev) => {
            const existing = prev.find(
                (entry) => entry.productId === product.id,
            );

            if (existing) {
                const targetQty = Math.min(
                    product.stock,
                    existing.quantity + quantityToAdd,
                );

                return prev.map((entry) =>
                    entry.productId === product.id
                        ? { ...entry, quantity: targetQty }
                        : entry,
                );
            }

            const initialQty = Math.min(
                product.stock,
                Math.max(1, quantityToAdd),
            );

            return [...prev, { productId: product.id, quantity: initialQty }];
        });
    }, []);

    const removeFromCart = useCallback((productId: number) => {
        setCartEntries((prev) =>
            prev.filter((entry) => entry.productId !== productId),
        );
    }, []);

    const clearCart = useCallback(() => {
        setCartEntries([]);
    }, []);

    const updateQuantity = useCallback(
        (productId: number, qty: number) => {
            if (qty <= 0) {
                removeFromCart(productId);

                return;
            }

            const stock = productMap.get(productId)?.stock ?? qty;

            setCartEntries((prev) =>
                prev.map((entry) =>
                    entry.productId === productId
                        ? { ...entry, quantity: Math.min(qty, stock) }
                        : entry,
                ),
            );
        },
        [removeFromCart, productMap],
    );

    const handleBarcodeScanned = useCallback(
        (code: string) => {
            const cleanCode = code.trim();

            if (!cleanCode) {
                return;
            }

            const match = products.find(
                (p) =>
                    (p.sku &&
                        p.sku.toLowerCase() === cleanCode.toLowerCase()) ||
                    p.name.toLowerCase() === cleanCode.toLowerCase(),
            );

            if (match) {
                if (match.stock > 0) {
                    addToCart(match, 1);
                }
            } else if (isOwnerOrManager) {
                setQuickRegisterSku(cleanCode);
            }
        },
        [products, addToCart, isOwnerOrManager],
    );

    // Stable ref-based keyboard shortcut & HID scanner listener (no churn per keystroke)
    const keyStateRef = useRef({
        cartLength: cart.length,
        hasSession: Boolean(activeSession),
        showCheckout,
        showEndSession,
        showStartSession,
        quickRegisterSku,
        search,
        handleBarcodeScanned,
    });

    useEffect(() => {
        keyStateRef.current = {
            cartLength: cart.length,
            hasSession: Boolean(activeSession),
            showCheckout,
            showEndSession,
            showStartSession,
            quickRegisterSku,
            search,
            handleBarcodeScanned,
        };
    });

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const state = keyStateRef.current;

            if (e.key === 'F2') {
                e.preventDefault();
                searchRef.current?.focus();
                searchRef.current?.select();

                return;
            }

            if (e.key === 'F4') {
                e.preventDefault();

                if (
                    state.cartLength > 0 &&
                    state.hasSession &&
                    !state.showCheckout &&
                    !state.quickRegisterSku
                ) {
                    setShowCheckout(true);
                }

                return;
            }

            if (
                e.key === 'Escape' &&
                document.activeElement === searchRef.current &&
                state.search
            ) {
                setSearch('');
                setVisibleLimit(VISIBLE_PRODUCTS_STEP);

                return;
            }

            const target = e.target as HTMLElement | null;
            const isTypingInInput =
                target &&
                (target.tagName === 'INPUT' ||
                    target.tagName === 'TEXTAREA' ||
                    target.isContentEditable);

            if (
                isTypingInInput ||
                state.showCheckout ||
                state.showEndSession ||
                state.showStartSession ||
                state.quickRegisterSku
            ) {
                return;
            }

            const now = Date.now();

            if (e.key === 'Enter') {
                if (
                    hidBufferRef.current.buffer.length >= 3 &&
                    now - hidBufferRef.current.lastTime < 150
                ) {
                    e.preventDefault();
                    const scanned = hidBufferRef.current.buffer;
                    hidBufferRef.current.buffer = '';
                    state.handleBarcodeScanned(scanned);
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
    }, []);

    const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            const query = search.trim();

            if (!query) {
                return;
            }

            const exactMatch = products.find(
                (p) =>
                    (p.sku && p.sku.toLowerCase() === query.toLowerCase()) ||
                    p.name.toLowerCase() === query.toLowerCase(),
            );

            if (exactMatch) {
                if (exactMatch.stock > 0) {
                    addToCart(exactMatch);
                    setSearch('');
                    setVisibleLimit(VISIBLE_PRODUCTS_STEP);
                }
            } else if (isOwnerOrManager) {
                setQuickRegisterSku(query);
            }
        }
    };

    const getItemDiscount = useCallback(
        (productId: number, quantity: number, unitPrice: number): number => {
            let bestDiscount = 0;
            let matchedPriority: number | null = null;
            const itemSub = Math.round(unitPrice * quantity);

            for (const offer of activeOffers) {
                if (
                    matchedPriority !== null &&
                    offer.priority < matchedPriority
                ) {
                    break;
                }

                for (const rule of offer.rules || []) {
                    if (
                        rule.product_id === productId &&
                        quantity >= rule.minimal_quantity
                    ) {
                        const discount =
                            rule.offer_type === 'percentage'
                                ? Math.floor(
                                      (itemSub * rule.discount_value) / 100,
                                  )
                                : Math.floor(rule.discount_value * quantity);

                        if (discount > 0) {
                            if (matchedPriority === null) {
                                matchedPriority = offer.priority;
                            }

                            if (discount > bestDiscount) {
                                bestDiscount = discount;
                            }
                        }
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
        (sum, item) =>
            sum +
            getItemDiscount(item.product.id, item.quantity, item.unitPrice),
        0,
    );
    const total = Math.max(0, subtotal - totalDiscount);

    return (
        <>
            <Head title="Punto de Venta" />

            <div className="flex flex-col gap-4 p-3 pb-28 sm:p-4 lg:h-[calc(100dvh-4rem)] lg:flex-row lg:pb-4">
                <div className="flex flex-1 flex-col gap-4 rounded-2xl border border-border/50 bg-card p-3 shadow-sm sm:p-5 lg:overflow-hidden">
                    <div className="flex items-center gap-2">
                        <div className="neo-focus relative flex-1 rounded-xl border border-border/50 bg-background">
                            <Search className="absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                            <input
                                ref={searchRef}
                                type="search"
                                enterKeyHint="search"
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    setVisibleLimit(VISIBLE_PRODUCTS_STEP);
                                }}
                                onKeyDown={handleSearchKeyDown}
                                placeholder="Escanear código o buscar producto (F2)..."
                                className="h-12 w-full rounded-xl bg-transparent pr-12 pl-12 text-base outline-none placeholder:text-muted-foreground/60 sm:h-14 sm:text-lg"
                                autoFocus={!isMobile}
                                id="pos-search-input"
                            />
                            {search && (
                                <button
                                    type="button"
                                    aria-label="Limpiar búsqueda"
                                    onClick={() => {
                                        setSearch('');
                                        setVisibleLimit(VISIBLE_PRODUCTS_STEP);
                                        searchRef.current?.focus();
                                    }}
                                    className="absolute top-1/2 right-4 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground"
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

                    <div className="flex-1 pr-0 lg:overflow-y-auto lg:pr-1">
                        {filteredProducts.length === 0 ? (
                            <div className="flex min-h-[260px] flex-col items-center justify-center p-4 text-center text-muted-foreground">
                                <Package className="mb-3 h-16 w-16 opacity-30" />
                                <p className="text-lg font-medium">
                                    No se encontraron productos
                                </p>
                                <p className="mt-1 text-sm">
                                    Intenta con otro término de búsqueda
                                </p>
                                {search.trim().length > 0 &&
                                    isOwnerOrManager && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() =>
                                                setQuickRegisterSku(
                                                    search.trim(),
                                                )
                                            }
                                            className="mt-4 gap-2 border-primary/50 text-primary transition-colors hover:bg-primary/10"
                                        >
                                            <PackagePlus className="h-4 w-4" />
                                            Registrar &quot;{search.trim()}
                                            &quot; como nuevo producto
                                        </Button>
                                    )}
                            </div>
                        ) : (
                            <>
                                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4 2xl:grid-cols-5">
                                    {visibleProducts.map((product) => (
                                        <button
                                            key={product.id}
                                            type="button"
                                            onClick={() => addToCart(product)}
                                            disabled={product.stock <= 0}
                                            style={{
                                                contentVisibility: 'auto',
                                                containIntrinsicSize:
                                                    'auto 190px',
                                            }}
                                            className={cn(
                                                'card-hover group relative flex flex-col rounded-xl border border-border/40 bg-card p-2.5 text-left transition-all sm:p-3.5',
                                                product.stock <= 0
                                                    ? 'cursor-not-allowed opacity-50'
                                                    : 'hover:border-primary/40 hover:shadow-md active:scale-[0.98]',
                                            )}
                                            id={`product-card-${product.id}`}
                                        >
                                            <div className="relative mb-2 flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-border/30 bg-muted/50">
                                                {product.image_url ||
                                                product.image ? (
                                                    <img
                                                        src={
                                                            product.image_url ||
                                                            `/storage/${product.image}`
                                                        }
                                                        alt={product.name}
                                                        loading="lazy"
                                                        decoding="async"
                                                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                                        onError={(e) => {
                                                            (
                                                                e.currentTarget as HTMLElement
                                                            ).style.display =
                                                                'none';
                                                        }}
                                                    />
                                                ) : (
                                                    <Package className="h-8 w-8 text-muted-foreground/40 sm:h-10 sm:w-10" />
                                                )}
                                            </div>

                                            <p className="line-clamp-2 text-xs leading-tight font-semibold sm:text-sm">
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
                                                        product.stock <=
                                                            product.critical_stock
                                                            ? 'stock-critical'
                                                            : product.stock <=
                                                                product.critical_stock *
                                                                    3
                                                              ? 'stock-low'
                                                              : 'stock-ok',
                                                    )}
                                                >
                                                    Stock: {product.stock}
                                                </span>
                                            </div>

                                            {offerProductIds.has(
                                                product.id,
                                            ) && (
                                                <div className="absolute top-1 right-1 rounded-full bg-primary px-1.5 py-0.5 text-[9px] font-bold text-primary-foreground shadow-sm sm:text-[10px]">
                                                    OFERTA
                                                </div>
                                            )}
                                        </button>
                                    ))}
                                </div>

                                {filteredProducts.length > visibleLimit && (
                                    <div className="mt-4 flex justify-center">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() =>
                                                setVisibleLimit(
                                                    (prev) =>
                                                        prev +
                                                        VISIBLE_PRODUCTS_STEP,
                                                )
                                            }
                                        >
                                            Mostrar más (
                                            {filteredProducts.length -
                                                visibleLimit}{' '}
                                            restantes)
                                        </Button>
                                    </div>
                                )}
                            </>
                        )}
                    </div>

                    {activeSession ? (
                        <div className="flex flex-col gap-2 rounded-xl bg-muted/50 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:text-sm">
                            <span className="text-muted-foreground">
                                Sesión activa:{' '}
                                <span className="font-medium text-foreground">
                                    {new Date(
                                        activeSession.start_date,
                                    ).toLocaleTimeString('es-CL', {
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

                {isDesktopLg && (
                    <div className="flex w-[340px] flex-col rounded-2xl border border-border/50 bg-card shadow-sm xl:w-[380px]">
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
                )}
            </div>

            {!isDesktopLg && (
                <>
                    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-card/95 px-4 py-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lg backdrop-blur-md">
                        <div className="flex items-center justify-between gap-3">
                            <button
                                type="button"
                                onClick={() => setShowMobileCart(true)}
                                className="flex flex-1 items-center gap-2.5 rounded-xl border border-border/50 bg-muted/40 px-3 py-2 text-left"
                            >
                                <div className="relative">
                                    <ShoppingCart className="h-5 w-5 text-primary" />
                                    {cart.length > 0 && (
                                        <span className="absolute -top-2 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                                            {cart.reduce(
                                                (s, i) => s + i.quantity,
                                                0,
                                            )}
                                        </span>
                                    )}
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[11px] leading-tight text-muted-foreground">
                                        Total orden
                                    </p>
                                    <p className="text-base leading-tight font-bold text-primary">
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

                    {showMobileCart && (
                        <Sheet
                            open={showMobileCart}
                            onOpenChange={setShowMobileCart}
                        >
                            <SheetContent
                                side="bottom"
                                className="flex h-[85dvh] flex-col rounded-t-2xl p-0"
                            >
                                <SheetHeader className="border-b border-border/50 px-4 py-3">
                                    <SheetTitle className="flex items-center gap-2 text-base">
                                        <ShoppingCart className="h-5 w-5 text-primary" />
                                        Carrito de Compras (
                                        {cart.reduce(
                                            (s, i) => s + i.quantity,
                                            0,
                                        )}
                                        )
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
                    )}
                </>
            )}

            <Suspense fallback={null}>
                {showStartSession && !activeSession && (
                    <StartSessionDialog
                        open={showStartSession && !activeSession}
                        onClose={() => setShowStartSession(false)}
                        tenantPrefix={tenantPrefix}
                    />
                )}

                {showEndSession && (
                    <EndSessionDialog
                        open={showEndSession}
                        onClose={() => setShowEndSession(false)}
                        session={activeSession}
                        cashMovements={cashMovements}
                        tenantPrefix={tenantPrefix}
                    />
                )}

                {showCashMovement && (
                    <CashMovementDialog
                        open={showCashMovement}
                        onClose={() => setShowCashMovement(false)}
                        sessionId={activeSession?.id}
                        movements={cashMovements}
                        tenantPrefix={tenantPrefix}
                    />
                )}

                {showRecentOrders && (
                    <RecentOrdersDialog
                        open={showRecentOrders}
                        onClose={() => setShowRecentOrders(false)}
                        orders={recentOrders}
                        canCancel={isOwnerOrManager}
                        tenantPrefix={tenantPrefix}
                        onReprint={(reprintReceipt) =>
                            setReceipt(reprintReceipt)
                        }
                    />
                )}

                {showCheckout && (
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
                )}

                {receipt && (
                    <ReceiptDialog
                        receipt={receipt}
                        storeName={storeName}
                        onClose={() => setReceipt(null)}
                    />
                )}

                {showScanner && (
                    <BarcodeScannerModal
                        open={showScanner}
                        onClose={() => setShowScanner(false)}
                        onScan={handleBarcodeScanned}
                    />
                )}

                {!!quickRegisterSku && isOwnerOrManager && (
                    <QuickProductModal
                        open={!!quickRegisterSku}
                        onClose={() => setQuickRegisterSku(null)}
                        sku={quickRegisterSku || ''}
                        tenantPrefix={tenantPrefix}
                        onSuccess={(newProduct, initialQuantity) => {
                            addToCart(newProduct, initialQuantity);
                            setSearch('');
                            setVisibleLimit(VISIBLE_PRODUCTS_STEP);
                        }}
                    />
                )}
            </Suspense>
        </>
    );
}

POS.layout = {
    breadcrumbs: [{ title: 'Punto de Venta', href: '/pos' }],
};
