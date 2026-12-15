import { ArrowUpDown, BarChart3, DollarSign } from 'lucide-react';
import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Legend,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { formatCLP } from '@/lib/utils';

export interface ChartSalePoint {
    date: string;
    total: number;
    count: number;
    day: string;
}

export interface ChartPiePoint {
    name: string;
    value: number;
    count: number;
}

export interface ChartMovementPoint {
    date: string;
    day: string;
    [key: string]: string | number;
}

interface TooltipPayloadEntry {
    name?: string;
    value?: number | string;
    color?: string;
}

interface ChartTooltipProps {
    active?: boolean;
    payload?: TooltipPayloadEntry[];
    label?: string | number;
}

const PIE_COLORS = ['#D4930D', '#2A9D8F', '#6C63FF', '#E76F51'];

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

const CHART_GOLD = '#D4930D';
const CHART_GRID = 'rgba(128,128,128,0.12)';
const CHART_TICK = '#888888';

function getMovementColor(type: string): string {
    return MOVEMENT_COLORS[type.toLowerCase()] ?? '#888888';
}

function CustomSalesTooltip({ active, payload, label }: ChartTooltipProps) {
    if (!active || !payload?.length) {
        return null;
    }

    return (
        <div className="rounded-xl border border-border/60 bg-card/95 px-4 py-3 shadow-xl backdrop-blur-md">
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">
                Día {label}
            </p>
            {payload.map((entry, i) => (
                <p
                    key={i}
                    className="text-sm font-bold"
                    style={{ color: entry.color }}
                >
                    {entry.name}:{' '}
                    {typeof entry.value === 'number' &&
                    entry.name !== 'Transacciones'
                        ? formatCLP(entry.value)
                        : entry.value}
                </p>
            ))}
        </div>
    );
}

function CustomMovementTooltip({ active, payload, label }: ChartTooltipProps) {
    if (!active || !payload?.length) {
        return null;
    }

    return (
        <div className="rounded-xl border border-border/60 bg-card/95 px-4 py-3 shadow-xl backdrop-blur-md">
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">
                Día {label}
            </p>
            {payload.map((entry, i) => (
                <p
                    key={i}
                    className="text-sm font-bold capitalize"
                    style={{ color: entry.color }}
                >
                    {entry.name}: {entry.value}
                </p>
            ))}
        </div>
    );
}

function EmptyChart({ text }: { text: string }) {
    return (
        <div className="flex h-[200px] flex-col items-center justify-center text-muted-foreground">
            <BarChart3 className="mb-2 h-10 w-10 opacity-15" />
            <p className="text-sm">{text}</p>
        </div>
    );
}

export function SalesOverviewCharts({
    chartSalesData,
    pieData,
}: {
    chartSalesData: ChartSalePoint[];
    pieData: ChartPiePoint[];
}) {
    return (
        <>
            <div className="rounded-2xl border border-border/50 bg-card p-5 shadow-sm lg:col-span-2">
                <div className="mb-4 flex items-center gap-2">
                    <BarChart3 className="h-5 w-5 text-primary" />
                    <h2 className="font-bold">Ventas Diarias</h2>
                </div>
                {chartSalesData.length === 0 ? (
                    <EmptyChart text="No hay ventas registradas este mes" />
                ) : (
                    <ResponsiveContainer width="100%" height={280}>
                        <AreaChart
                            data={chartSalesData}
                            margin={{ top: 5, right: 5, left: -10, bottom: 0 }}
                        >
                            <defs>
                                <linearGradient
                                    id="salesGradient"
                                    x1="0"
                                    y1="0"
                                    x2="0"
                                    y2="1"
                                >
                                    <stop
                                        offset="5%"
                                        stopColor={CHART_GOLD}
                                        stopOpacity={0.3}
                                    />
                                    <stop
                                        offset="95%"
                                        stopColor={CHART_GOLD}
                                        stopOpacity={0}
                                    />
                                </linearGradient>
                            </defs>
                            <CartesianGrid
                                strokeDasharray="3 3"
                                stroke={CHART_GRID}
                            />
                            <XAxis
                                dataKey="day"
                                tick={{ fontSize: 11, fill: CHART_TICK }}
                                axisLine={false}
                                tickLine={false}
                            />
                            <YAxis
                                tick={{ fontSize: 11, fill: CHART_TICK }}
                                tickFormatter={(v) =>
                                    `$${(Number(v) / 1000).toFixed(0)}k`
                                }
                                axisLine={false}
                                tickLine={false}
                            />
                            <Tooltip content={<CustomSalesTooltip />} />
                            <Area
                                type="monotone"
                                dataKey="total"
                                name="Ventas"
                                stroke={CHART_GOLD}
                                strokeWidth={2.5}
                                fill="url(#salesGradient)"
                                dot={{ fill: CHART_GOLD, strokeWidth: 0, r: 3 }}
                                activeDot={{
                                    r: 5,
                                    strokeWidth: 2,
                                    stroke: '#fff',
                                }}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                )}
            </div>

            <div className="rounded-2xl border border-border/50 bg-card p-5 shadow-sm">
                <div className="mb-4 flex items-center gap-2">
                    <DollarSign className="h-5 w-5 text-primary" />
                    <h2 className="font-bold">Métodos de Pago</h2>
                </div>
                {pieData.length === 0 ? (
                    <EmptyChart text="Sin datos de pago" />
                ) : (
                    <div className="flex flex-col items-center">
                        <ResponsiveContainer width="100%" height={200}>
                            <PieChart>
                                <Pie
                                    data={pieData}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={55}
                                    outerRadius={80}
                                    paddingAngle={4}
                                    dataKey="value"
                                    stroke="none"
                                >
                                    {pieData.map((_, index) => (
                                        <Cell
                                            key={`cell-${index}`}
                                            fill={
                                                PIE_COLORS[
                                                    index % PIE_COLORS.length
                                                ]
                                            }
                                        />
                                    ))}
                                </Pie>
                                <Tooltip
                                    formatter={(value) =>
                                        formatCLP(Number(value ?? 0))
                                    }
                                    contentStyle={{
                                        borderRadius: '12px',
                                        border: '1px solid rgba(128,128,128,0.15)',
                                        backdropFilter: 'blur(12px)',
                                        fontSize: '13px',
                                    }}
                                />
                            </PieChart>
                        </ResponsiveContainer>
                        <div className="mt-2 flex w-full flex-col gap-2">
                            {pieData.map((entry, i) => (
                                <div
                                    key={entry.name}
                                    className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2"
                                >
                                    <div className="flex items-center gap-2">
                                        <div
                                            className="h-3 w-3 rounded-full"
                                            style={{
                                                background:
                                                    PIE_COLORS[
                                                        i % PIE_COLORS.length
                                                    ],
                                            }}
                                        />
                                        <span className="text-sm font-medium">
                                            {entry.name}
                                        </span>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-sm font-bold">
                                            {formatCLP(entry.value)}
                                        </span>
                                        <span className="ml-2 text-xs text-muted-foreground">
                                            ({entry.count})
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}

export function MovementsChartCard({
    chartMovementsData,
    movementTypes,
}: {
    chartMovementsData: ChartMovementPoint[];
    movementTypes: string[];
}) {
    return (
        <div className="rounded-2xl border border-border/50 bg-card p-5 shadow-sm lg:col-span-2">
            <div className="mb-4 flex items-center gap-2">
                <ArrowUpDown className="h-5 w-5 text-violet-500" />
                <h2 className="font-bold">Movimientos de Inventario</h2>
            </div>
            {chartMovementsData.length === 0 ? (
                <EmptyChart text="No hay movimientos registrados este mes" />
            ) : (
                <ResponsiveContainer width="100%" height={280}>
                    <BarChart
                        data={chartMovementsData}
                        margin={{ top: 5, right: 5, left: -10, bottom: 0 }}
                    >
                        <CartesianGrid
                            strokeDasharray="3 3"
                            stroke={CHART_GRID}
                        />
                        <XAxis
                            dataKey="day"
                            tick={{ fontSize: 11, fill: CHART_TICK }}
                            axisLine={false}
                            tickLine={false}
                        />
                        <YAxis
                            tick={{ fontSize: 11, fill: CHART_TICK }}
                            axisLine={false}
                            tickLine={false}
                            allowDecimals={false}
                        />
                        <Tooltip content={<CustomMovementTooltip />} />
                        <Legend
                            wrapperStyle={{
                                fontSize: '12px',
                                paddingTop: '8px',
                            }}
                            formatter={(value: string) => (
                                <span className="capitalize">{value}</span>
                            )}
                        />
                        {movementTypes.map((type) => (
                            <Bar
                                key={type}
                                dataKey={type}
                                name={type}
                                stackId="movements"
                                fill={getMovementColor(type)}
                                radius={[3, 3, 0, 0]}
                            />
                        ))}
                    </BarChart>
                </ResponsiveContainer>
            )}
        </div>
    );
}
