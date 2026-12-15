import { Head, router, usePage } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    AlertTriangle,
    ArrowUpDown,
    BarChart3,
    ChevronLeft,
    ChevronRight,
    DollarSign,
    Package,
    ShoppingCart,
    ThumbsDown,
    TrendingUp,
    Trophy,
} from 'lucide-react';
import { lazy, Suspense, useMemo } from 'react';
import { cn, formatCLP } from '@/lib/utils';

const SalesOverviewCharts = lazy(() =>
    import('@/features/dashboard/components/DashboardCharts').then((m) => ({
        default: m.SalesOverviewCharts,
    })),
);

const MovementsChartCard = lazy(() =>
    import('@/features/dashboard/components/DashboardCharts').then((m) => ({
        default: m.MovementsChartCard,
    })),
);

interface DailySale {
    date: string;
    total: number;
    count: number;
}

interface SaleByMethod {
    method: 'cash' | 'card' | 'transfer' | 'credit';
    total: number;
    count: number;
}

interface ProductRanking {
    product_id: number;
    name: string;
    sku: string | null;
    total_quantity: number;
    total_revenue: number;
}

interface CriticalStockProduct {
    id: number;
    name: string;
    sku: string | null;
    stock: number;
    critical_stock: number;
    price: number;
}

interface MovementSummary {
    type: string;
    count: number;
    total_units: number;
}

interface DailyMovement {
    date: string;
    [key: string]: string | number;
}

interface Props {
    currentMonth: string;
    canViewFinancials?: boolean;
    dailySales: DailySale[];
    salesByMethod: SaleByMethod[];
    totalSales: number;
    totalSalesCount: number;
    totalPurchases: number;
    grossProfit?: number;
    totalExpenses?: number;
    netProfit?: number;
    topProducts: ProductRanking[];
    bottomProducts: ProductRanking[];
    criticalStock: CriticalStockProduct[];
    criticalStockTotal?: number;
    movements: MovementSummary[];
    dailyMovements: DailyMovement[];
}

const MONTH_NAMES = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
];

const METHOD_LABELS: Record<string, string> = {
    cash: 'Efectivo',
    card: 'Tarjeta',
    transfer: 'Transferencia',
    credit: 'Fiado',
};

const MOVEMENT_COLORS: Record<string, string> = {
    entrada: '#2A9D8F',
    salida: '#E76F51',
    ajuste: '#6C63FF',
    adjustment: '#6C63FF',
    venta: '#D4930D',
    sale: '#D4930D',
    compra: '#2A9D8F',
    purchase: '#2A9D8F',
    return: '#E76F51',
    initial: '#2A9D8F',
    import: '#6C63FF',
};

const getMovementColor = (type: string) =>
    MOVEMENT_COLORS[type.toLowerCase()] ?? '#888888';

function ChartsSkeleton({ spanTwo = false }: { spanTwo?: boolean }) {
    return (
        <>
            <div
                className={cn(
                    'h-[350px] animate-pulse rounded-2xl border border-border/50 bg-card/60 p-5',
                    spanTwo && 'lg:col-span-2',
                )}
            />
            {spanTwo && (
                <div className="h-[350px] animate-pulse rounded-2xl border border-border/50 bg-card/60 p-5" />
            )}
        </>
    );
}

export default function Dashboard({
    currentMonth,
    canViewFinancials = false,
    dailySales,
    salesByMethod,
    totalSales,
    totalSalesCount,
    totalPurchases,
    grossProfit = 0,
    totalExpenses = 0,
    netProfit = 0,
    topProducts,
    bottomProducts,
    criticalStock,
    criticalStockTotal,
    movements,
    dailyMovements,
}: Props) {
    const { current_tenant } = usePage<{ current_tenant?: string }>().props;
    const tenantPrefix = current_tenant ? `/${current_tenant}` : '/default';

    const [year, month] = currentMonth.split('-').map(Number);
    const monthLabel = `${MONTH_NAMES[month - 1]} ${year}`;

    const navigateMonth = (direction: -1 | 1) => {
        const date = new Date(year, month - 1 + direction, 1);
        const newMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        router.get(
            `${tenantPrefix}/dashboard`,
            { month: newMonth },
            {
                preserveState: true,
                preserveScroll: true,
                only: [
                    'currentMonth',
                    'dailySales',
                    'salesByMethod',
                    'totalSales',
                    'totalSalesCount',
                    'totalPurchases',
                    'grossProfit',
                    'totalExpenses',
                    'netProfit',
                    'topProducts',
                    'bottomProducts',
                    'criticalStock',
                    'criticalStockTotal',
                    'movements',
                    'dailyMovements',
                ],
            },
        );
    };

    const avgDailySales =
        dailySales.length > 0 ? Math.round(totalSales / dailySales.length) : 0;

    const chartSalesData = useMemo(
        () =>
            dailySales.map((d) => ({
                ...d,
                day: new Date(d.date + 'T12:00:00').getDate().toString(),
            })),
        [dailySales],
    );

    const pieData = useMemo(
        () =>
            salesByMethod.map((s) => ({
                name: METHOD_LABELS[s.method] ?? s.method,
                value: s.total,
                count: s.count,
            })),
        [salesByMethod],
    );

    const movementTypes = useMemo(() => {
        const types = new Set<string>();
        dailyMovements.forEach((d) => {
            Object.keys(d).forEach((k) => {
                if (k !== 'date') {
                    types.add(k);
                }
            });
        });

        return Array.from(types);
    }, [dailyMovements]);

    const chartMovementsData = useMemo(
        () =>
            dailyMovements.map((d) => ({
                ...d,
                day: new Date(d.date + 'T12:00:00').getDate().toString(),
            })),
        [dailyMovements],
    );

    const totalMovements = movements.reduce((sum, m) => sum + m.count, 0);

    return (
        <>
            <Head title="Dashboard" />

            <div className="flex flex-col gap-5 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-extrabold tracking-tight">
                            Dashboard
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Resumen general del negocio
                        </p>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl border border-border/50 bg-card px-2 py-1.5 shadow-sm">
                        <button
                            type="button"
                            onClick={() => navigateMonth(-1)}
                            aria-label="Mes anterior"
                            className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            id="dashboard-prev-month"
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </button>
                        <span className="min-w-[9rem] text-center text-sm font-bold sm:min-w-[10rem]">
                            {monthLabel}
                        </span>
                        <button
                            type="button"
                            onClick={() => navigateMonth(1)}
                            aria-label="Mes siguiente"
                            className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            id="dashboard-next-month"
                        >
                            <ChevronRight className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                <div
                    className={cn(
                        'grid gap-4 md:grid-cols-2',
                        canViewFinancials ? 'lg:grid-cols-5' : 'lg:grid-cols-3',
                    )}
                >
                    <KPICard
                        icon={DollarSign}
                        title="Ventas del Mes"
                        value={formatCLP(totalSales)}
                        subtitle={`${totalSalesCount} boletas emitidas`}
                        accentClass="text-primary bg-primary/10"
                    />
                    {canViewFinancials && (
                        <KPICard
                            icon={TrendingUp}
                            title="Utilidad Bruta / Neta"
                            value={formatCLP(grossProfit)}
                            subtitle={`Neta: ${formatCLP(netProfit)} (Gastos: ${formatCLP(totalExpenses)})`}
                            accentClass="text-emerald-500 bg-emerald-500/10"
                        />
                    )}
                    <KPICard
                        icon={ShoppingCart}
                        title="Promedio Diario"
                        value={formatCLP(avgDailySales)}
                        subtitle={`en ${dailySales.length} días con ventas`}
                        accentClass="text-cyan-500 bg-cyan-500/10"
                    />
                    {canViewFinancials && (
                        <KPICard
                            icon={Package}
                            title="Compras del Mes"
                            value={formatCLP(totalPurchases)}
                            subtitle="total invertido"
                            accentClass="text-blue-500 bg-blue-500/10"
                        />
                    )}
                    <KPICard
                        icon={ArrowUpDown}
                        title="Movimientos"
                        value={totalMovements.toString()}
                        subtitle="movimientos de inventario"
                        accentClass="text-violet-500 bg-violet-500/10"
                    />
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Suspense fallback={<ChartsSkeleton spanTwo />}>
                        <SalesOverviewCharts
                            chartSalesData={chartSalesData}
                            pieData={pieData}
                        />
                    </Suspense>
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Suspense fallback={<ChartsSkeleton />}>
                        <MovementsChartCard
                            chartMovementsData={chartMovementsData}
                            movementTypes={movementTypes}
                        />
                    </Suspense>

                    <div className="rounded-2xl border border-border/50 bg-card p-5 shadow-sm">
                        <div className="mb-4 flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5 text-destructive" />
                            <h2 className="font-bold">Stock Crítico</h2>
                            {(criticalStockTotal ?? criticalStock.length) >
                                0 && (
                                <span className="ml-auto rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-bold text-destructive">
                                    {criticalStockTotal ?? criticalStock.length}
                                </span>
                            )}
                        </div>
                        {criticalStock.length === 0 ? (
                            <div className="flex h-[250px] flex-col items-center justify-center text-muted-foreground">
                                <Package className="mb-2 h-10 w-10 opacity-20" />
                                <p className="text-sm font-medium">
                                    Sin productos en stock crítico
                                </p>
                                <p className="text-xs">¡Todo en orden!</p>
                            </div>
                        ) : (
                            <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
                                {criticalStock.map((product) => {
                                    const pct =
                                        product.critical_stock > 0
                                            ? Math.min(
                                                  (product.stock /
                                                      product.critical_stock) *
                                                      100,
                                                  100,
                                              )
                                            : 0;

                                    return (
                                        <div
                                            key={product.id}
                                            className="rounded-xl border border-destructive/20 bg-destructive/5 px-3.5 py-2.5 transition-all hover:border-destructive/40"
                                        >
                                            <div className="flex items-start justify-between">
                                                <div className="flex-1 pr-2">
                                                    <p className="text-sm leading-tight font-semibold">
                                                        {product.name}
                                                    </p>
                                                    {product.sku && (
                                                        <p className="font-mono text-xs text-muted-foreground">
                                                            {product.sku}
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-lg font-extrabold text-destructive">
                                                        {product.stock}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground">
                                                        /{' '}
                                                        {product.critical_stock}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-destructive/10">
                                                <div
                                                    className="h-full rounded-full bg-destructive transition-all"
                                                    style={{ width: `${pct}%` }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-2xl border border-border/50 bg-card p-5 shadow-sm">
                        <div className="mb-4 flex items-center gap-2">
                            <Trophy className="h-5 w-5 text-amber-500" />
                            <h2 className="font-bold">
                                Productos Más Vendidos
                            </h2>
                        </div>
                        {topProducts.length === 0 ? (
                            <EmptyState text="Sin datos de ventas este mes" />
                        ) : (
                            <div className="space-y-2">
                                {topProducts.map((product, index) => {
                                    const maxQty =
                                        topProducts[0]?.total_quantity || 1;
                                    const pct =
                                        (product.total_quantity / maxQty) * 100;

                                    return (
                                        <div
                                            key={product.product_id}
                                            className="group"
                                        >
                                            <div className="flex items-center gap-3 rounded-xl bg-muted/30 px-3.5 py-3 transition-all hover:bg-muted/50">
                                                <span
                                                    className={cn(
                                                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold',
                                                        index === 0
                                                            ? 'bg-amber-500/15 text-amber-600'
                                                            : index === 1
                                                              ? 'bg-zinc-400/15 text-zinc-500'
                                                              : index === 2
                                                                ? 'bg-orange-400/15 text-orange-500'
                                                                : 'bg-muted text-muted-foreground',
                                                    )}
                                                >
                                                    {index + 1}
                                                </span>
                                                <div className="min-w-0 flex-1">
                                                    <p className="truncate text-sm font-semibold">
                                                        {product.name}
                                                    </p>
                                                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-primary/10">
                                                        <div
                                                            className="h-full rounded-full bg-primary/60 transition-all"
                                                            style={{
                                                                width: `${pct}%`,
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                                <div className="shrink-0 text-right">
                                                    <p className="text-sm font-bold text-primary">
                                                        {product.total_quantity}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground">
                                                        {formatCLP(
                                                            product.total_revenue,
                                                        )}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="rounded-2xl border border-border/50 bg-card p-5 shadow-sm">
                        <div className="mb-4 flex items-center gap-2">
                            <ThumbsDown className="h-5 w-5 text-orange-500" />
                            <h2 className="font-bold">
                                Productos Menos Vendidos
                            </h2>
                        </div>
                        {bottomProducts.length === 0 ? (
                            <EmptyState text="Sin datos de ventas este mes" />
                        ) : (
                            <div className="space-y-2">
                                {bottomProducts.map((product, index) => {
                                    const maxQty =
                                        bottomProducts[
                                            bottomProducts.length - 1
                                        ]?.total_quantity || 1;
                                    const pct =
                                        maxQty > 0
                                            ? (product.total_quantity /
                                                  maxQty) *
                                              100
                                            : 0;

                                    return (
                                        <div
                                            key={product.product_id}
                                            className="group"
                                        >
                                            <div className="flex items-center gap-3 rounded-xl bg-muted/30 px-3.5 py-3 transition-all hover:bg-muted/50">
                                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-500/10 text-xs font-extrabold text-orange-500">
                                                    {index + 1}
                                                </span>
                                                <div className="min-w-0 flex-1">
                                                    <p className="truncate text-sm font-semibold">
                                                        {product.name}
                                                    </p>
                                                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-orange-500/10">
                                                        <div
                                                            className="h-full rounded-full bg-orange-500/50 transition-all"
                                                            style={{
                                                                width: `${pct}%`,
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                                <div className="shrink-0 text-right">
                                                    <p className="text-sm font-bold text-orange-500">
                                                        {product.total_quantity}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground">
                                                        {formatCLP(
                                                            product.total_revenue,
                                                        )}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {movements.length > 0 && (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {movements.map((m) => (
                            <div
                                key={m.type}
                                className="rounded-2xl border border-border/50 bg-card px-4 py-4 shadow-sm transition-all hover:shadow-md"
                            >
                                <div className="mb-2 flex items-center gap-2">
                                    <div
                                        className="h-2.5 w-2.5 rounded-full"
                                        style={{
                                            background: getMovementColor(
                                                m.type,
                                            ),
                                        }}
                                    />
                                    <span className="text-sm font-semibold capitalize">
                                        {m.type}
                                    </span>
                                </div>
                                <p className="text-2xl font-extrabold">
                                    {m.count}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    {m.total_units} unidades totales
                                </p>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </>
    );
}

function KPICard({
    icon: Icon,
    title,
    value,
    subtitle,
    accentClass,
}: {
    icon: LucideIcon;
    title: string;
    value: string;
    subtitle: string;
    accentClass: string;
}) {
    return (
        <div
            className="card-hover rounded-2xl border border-border/50 bg-card p-5 shadow-sm"
            id={`kpi-${title.toLowerCase().replace(/\s+/g, '-')}`}
        >
            <div className="flex items-center gap-3">
                <div
                    className={cn(
                        'flex h-11 w-11 items-center justify-center rounded-xl',
                        accentClass,
                    )}
                >
                    <Icon className="h-5 w-5" />
                </div>
                <div>
                    <p className="text-xs font-medium text-muted-foreground">
                        {title}
                    </p>
                    <p className="text-xl leading-tight font-extrabold">
                        {value}
                    </p>
                </div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{subtitle}</p>
        </div>
    );
}

function EmptyState({ text }: { text: string }) {
    return (
        <div className="flex h-[200px] flex-col items-center justify-center text-muted-foreground">
            <BarChart3 className="mb-2 h-10 w-10 opacity-15" />
            <p className="text-sm">{text}</p>
        </div>
    );
}

Dashboard.layout = {
    breadcrumbs: [
        {
            title: 'Dashboard',
            href: '/dashboard',
        },
    ],
};
