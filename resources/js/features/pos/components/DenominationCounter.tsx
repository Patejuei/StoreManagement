import { Input } from '@/components/ui/input';
import { formatCLP } from '@/lib/utils';
import { DENOMINATIONS } from '../constants';

interface DenominationCounterProps {
    counts: Record<number, number>;
    onChange: (value: number, count: number) => void;
    compact?: boolean;
}

export function DenominationCounter({
    counts,
    onChange,
    compact = false,
}: DenominationCounterProps) {
    if (compact) {
        return (
            <div className="space-y-2">
                {DENOMINATIONS.map((d) => (
                    <div
                        key={d.value}
                        className="flex items-center gap-3 rounded-lg bg-muted/40 px-3 py-2"
                    >
                        <span className="w-20 text-sm font-bold">
                            {d.label}
                        </span>
                        <span className="text-muted-foreground">×</span>
                        <Input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            aria-label={`Cantidad de ${d.label}`}
                            value={counts[d.value] || ''}
                            onChange={(e) =>
                                onChange(
                                    d.value,
                                    Math.max(
                                        0,
                                        parseInt(e.target.value, 10) || 0,
                                    ),
                                )
                            }
                            className="h-9 w-20 text-center"
                        />
                        <span className="ml-auto text-sm text-muted-foreground">
                            = {formatCLP(d.value * (counts[d.value] || 0))}
                        </span>
                    </div>
                ))}
            </div>
        );
    }

    const groups = [
        {
            title: 'Billetes',
            items: DENOMINATIONS.filter((d) => d.type === 'bill'),
        },
        {
            title: 'Monedas',
            items: DENOMINATIONS.filter((d) => d.type === 'coin'),
        },
    ];

    return (
        <div className="space-y-4">
            {groups.map((group) => (
                <div key={group.title}>
                    <h3 className="mb-2 text-sm font-semibold tracking-wider text-muted-foreground uppercase">
                        {group.title}
                    </h3>
                    <div className="space-y-2">
                        {group.items.map((d) => (
                            <div
                                key={d.value}
                                className="flex items-center gap-3 rounded-lg bg-muted/40 px-3 py-2"
                            >
                                <span className="w-20 text-sm font-bold">
                                    {d.label}
                                </span>
                                <span className="text-muted-foreground">×</span>
                                <Input
                                    type="number"
                                    inputMode="numeric"
                                    min={0}
                                    aria-label={`Cantidad de ${d.label}`}
                                    value={counts[d.value] || ''}
                                    onChange={(e) =>
                                        onChange(
                                            d.value,
                                            Math.max(
                                                0,
                                                parseInt(e.target.value, 10) ||
                                                    0,
                                            ),
                                        )
                                    }
                                    className="h-9 w-20 text-center"
                                />
                                <span className="ml-auto text-sm font-medium text-muted-foreground">
                                    ={' '}
                                    {formatCLP(
                                        d.value * (counts[d.value] || 0),
                                    )}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
}
