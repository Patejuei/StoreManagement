import { Check, ChevronsUpDown, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { Product } from '@/types';

interface ProductComboboxProps {
    products: Product[];
    value: number;
    onChange: (productId: number) => void;
    placeholder?: string;
}

const MAX_VISIBLE_OPTIONS = 40;

export function ProductCombobox({
    products,
    value,
    onChange,
    placeholder = 'Seleccionar producto...',
}: ProductComboboxProps) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const containerRef = useRef<HTMLDivElement>(null);

    const selected = useMemo(
        () => products.find((p) => p.id === value) ?? null,
        [products, value],
    );

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();

        if (!q) {
            return products.slice(0, MAX_VISIBLE_OPTIONS);
        }

        const results: Product[] = [];

        for (const p of products) {
            if (
                p.name.toLowerCase().includes(q) ||
                (p.sku && p.sku.toLowerCase().includes(q))
            ) {
                results.push(p);

                if (results.length >= MAX_VISIBLE_OPTIONS) {
                    break;
                }
            }
        }

        return results;
    }, [products, query]);

    useEffect(() => {
        if (!open) {
            return;
        }

        const handleClickOutside = (event: MouseEvent) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(event.target as Node)
            ) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);

        return () =>
            document.removeEventListener('mousedown', handleClickOutside);
    }, [open]);

    return (
        <div ref={containerRef} className="relative mt-1">
            <Button
                type="button"
                variant="outline"
                role="combobox"
                aria-expanded={open}
                onClick={() => setOpen((prev) => !prev)}
                className="h-9 w-full justify-between px-3 text-left font-normal"
            >
                <span className="truncate">
                    {selected
                        ? `${selected.name}${selected.sku ? ` (${selected.sku})` : ''}`
                        : placeholder}
                </span>
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>

            {open && (
                <div className="absolute top-full right-0 left-0 z-50 mt-1 rounded-md border border-border bg-popover p-2 shadow-lg">
                    <div className="relative mb-2">
                        <Search className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Buscar por nombre o SKU..."
                            className="h-8 pl-8 text-sm"
                            autoFocus
                        />
                    </div>
                    <div className="max-h-52 overflow-y-auto">
                        {filtered.length === 0 ? (
                            <p className="py-4 text-center text-xs text-muted-foreground">
                                Sin coincidencias
                            </p>
                        ) : (
                            filtered.map((p) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => {
                                        onChange(p.id);
                                        setOpen(false);
                                        setQuery('');
                                    }}
                                    className={cn(
                                        'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground',
                                        value === p.id &&
                                            'bg-accent/60 font-medium',
                                    )}
                                >
                                    <Check
                                        className={cn(
                                            'h-3.5 w-3.5 shrink-0',
                                            value === p.id
                                                ? 'opacity-100'
                                                : 'opacity-0',
                                        )}
                                    />
                                    <span className="min-w-0 flex-1 truncate">
                                        {p.name}
                                        {p.sku && (
                                            <span className="ml-1.5 font-mono text-xs text-muted-foreground">
                                                ({p.sku})
                                            </span>
                                        )}
                                    </span>
                                </button>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
