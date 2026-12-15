import { usePage } from '@inertiajs/react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { SharedData } from '@/types';

export function FlashToaster() {
    const { flash } = usePage<SharedData>().props;
    const [dismissedKey, setDismissedKey] = useState<string | null>(null);

    const flashType = flash?.error
        ? 'error'
        : flash?.success
          ? 'success'
          : null;
    const flashMessage = flash?.error || flash?.success || null;
    const flashKey =
        flashType && flashMessage ? `${flashType}:${flashMessage}` : null;

    useEffect(() => {
        if (!flashKey) {
            return;
        }

        const delay = flashType === 'error' ? 5000 : 4000;
        const timer = setTimeout(() => {
            setDismissedKey(flashKey);
        }, delay);

        return () => clearTimeout(timer);
    }, [flashKey, flashType]);

    if (!flashKey || !flashMessage || dismissedKey === flashKey) {
        return null;
    }

    const isError = flashType === 'error';

    return (
        <div
            role={isError ? 'alert' : 'status'}
            aria-live={isError ? 'assertive' : 'polite'}
            className={`fixed top-4 right-4 z-50 flex max-w-md items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg backdrop-blur-md transition-all print:hidden ${
                isError
                    ? 'border-destructive/40 bg-destructive/15 text-destructive'
                    : 'border-primary/30 bg-primary/15 text-primary'
            }`}
        >
            {isError ? (
                <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span className="flex-1">{flashMessage}</span>
            <button
                type="button"
                onClick={() => setDismissedKey(flashKey)}
                aria-label="Cerrar notificación"
                className="rounded p-0.5 opacity-70 hover:opacity-100"
            >
                <X className="h-4 w-4" />
            </button>
        </div>
    );
}
