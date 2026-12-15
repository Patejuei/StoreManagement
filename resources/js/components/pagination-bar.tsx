import { router } from '@inertiajs/react';
import { cn } from '@/lib/utils';
import type { PaginatedData } from '@/types';

interface PaginationBarProps<T> {
    data: PaginatedData<T>;
    only?: string[];
}

function formatLinkLabel(label: string): string {
    return label
        .replace(/&laquo;/g, '«')
        .replace(/&raquo;/g, '»')
        .replace(/Previous/g, 'Anterior')
        .replace(/Next/g, 'Siguiente');
}

export function PaginationBar<T>({ data, only }: PaginationBarProps<T>) {
    if (data.last_page <= 1) {
        return null;
    }

    return (
        <div className="flex flex-col gap-2.5 border-t border-border/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">
                Mostrando {data.from ?? 0}–{data.to ?? 0} de {data.total}
            </p>
            <div className="flex flex-wrap gap-1">
                {data.links.map((link, idx) => (
                    <button
                        key={`${idx}-${link.label}`}
                        type="button"
                        onClick={() => {
                            if (link.url) {
                                router.get(
                                    link.url,
                                    {},
                                    {
                                        preserveState: true,
                                        preserveScroll: true,
                                        only,
                                    },
                                );
                            }
                        }}
                        disabled={!link.url || link.active}
                        className={cn(
                            'min-h-9 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                            link.active
                                ? 'bg-primary font-bold text-primary-foreground'
                                : link.url
                                  ? 'hover:bg-muted'
                                  : 'cursor-not-allowed opacity-40',
                        )}
                    >
                        {formatLinkLabel(link.label)}
                    </button>
                ))}
            </div>
        </div>
    );
}
