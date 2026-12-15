import { router } from '@inertiajs/react';
import { PackagePlus, Sparkles, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Product } from '@/types';

interface QuickProductModalProps {
    open: boolean;
    onClose: () => void;
    sku: string;
    tenantPrefix: string;
    onSuccess: (newProduct: Product, initialQuantity: number) => void;
}

export function QuickProductModal({
    open,
    onClose,
    sku,
    tenantPrefix,
    onSuccess,
}: QuickProductModalProps) {
    const [name, setName] = useState('');
    const [price, setPrice] = useState<number | ''>('');
    const [quantity, setQuantity] = useState<number>(1);
    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (processing) {
            return;
        }

        const validationErrors: Record<string, string> = {};

        if (!name.trim()) {
            validationErrors.name = 'El nombre es obligatorio.';
        }

        if (price === '' || price < 0) {
            validationErrors.price = 'Ingresa un precio válido.';
        }

        if (!quantity || quantity < 1) {
            validationErrors.quantity = 'La cantidad debe ser al menos 1.';
        }

        if (Object.keys(validationErrors).length > 0) {
            setErrors(validationErrors);

            return;
        }

        setProcessing(true);
        setErrors({});

        router.post(
            `${tenantPrefix}/pos/quick-product`,
            {
                name: name.trim(),
                price: Number(price),
                stock: Number(quantity),
                sku: sku.trim(),
            },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: (page) => {
                    setProcessing(false);
                    const pageProducts =
                        (page.props.products as Product[]) || [];
                    const found = pageProducts.find(
                        (p) => p.sku === sku.trim(),
                    );

                    if (!found) {
                        setErrors({
                            name: 'El producto se guardó, pero no pudo cargarse en el catálogo. Recarga la página para seleccionarlo.',
                        });

                        return;
                    }

                    onSuccess(found, Number(quantity));
                    onClose();
                },
                onError: (errs) => {
                    setProcessing(false);
                    setErrors(errs as Record<string, string>);
                },
                onFinish: () => {
                    setProcessing(false);
                },
            },
        );
    };

    return (
        <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={handleSubmit}>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-lg">
                            <PackagePlus className="h-5 w-5 text-primary" />
                            Producto No Registrado
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                            Este código de barras no existe en el inventario.
                            Ingrésalo rápidamente para agregarlo a la venta.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid gap-3.5 py-4">
                        {/* Barcode display */}
                        <div>
                            <Label className="text-xs text-muted-foreground">
                                Código de Barras (SKU)
                            </Label>
                            <Input
                                value={sku}
                                disabled
                                className="mt-1 cursor-not-allowed bg-muted/60 font-mono text-sm font-semibold text-foreground"
                            />
                        </div>

                        {/* Name */}
                        <div>
                            <Label
                                htmlFor="quick-product-name"
                                className="text-xs font-semibold"
                            >
                                Nombre o Descripción *
                            </Label>
                            <Input
                                id="quick-product-name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Ej: Atún en lomitos 160g"
                                className="mt-1 text-sm"
                                autoFocus
                            />
                            {errors.name && (
                                <p className="mt-1 text-xs text-destructive">
                                    {errors.name}
                                </p>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            {/* Price */}
                            <div>
                                <Label
                                    htmlFor="quick-product-price"
                                    className="text-xs font-semibold"
                                >
                                    Precio Venta (CLP) *
                                </Label>
                                <Input
                                    id="quick-product-price"
                                    type="number"
                                    inputMode="numeric"
                                    value={price}
                                    onChange={(e) =>
                                        setPrice(
                                            e.target.value === ''
                                                ? ''
                                                : parseInt(e.target.value, 10),
                                        )
                                    }
                                    onFocus={(e) => e.target.select()}
                                    placeholder="Ej: 1490"
                                    className="mt-1 text-sm font-semibold"
                                />
                                {errors.price && (
                                    <p className="mt-1 text-xs text-destructive">
                                        {errors.price}
                                    </p>
                                )}
                            </div>

                            {/* Quantity (determines initial stock & cart quantity) */}
                            <div>
                                <Label
                                    htmlFor="quick-product-qty"
                                    className="text-xs font-semibold"
                                >
                                    Cantidad / Stock Inicial *
                                </Label>
                                <Input
                                    id="quick-product-qty"
                                    type="number"
                                    inputMode="numeric"
                                    min="1"
                                    value={quantity}
                                    onChange={(e) =>
                                        setQuantity(
                                            Math.max(
                                                1,
                                                parseInt(e.target.value, 10) ||
                                                    1,
                                            ),
                                        )
                                    }
                                    onFocus={(e) => e.target.select()}
                                    className="mt-1 text-sm font-semibold"
                                />
                                {errors.quantity && (
                                    <p className="mt-1 text-xs text-destructive">
                                        {errors.quantity}
                                    </p>
                                )}
                            </div>
                        </div>

                        <p className="rounded-lg border border-border/50 bg-muted/40 p-2.5 text-[11px] text-muted-foreground">
                            💡 La cantidad ingresada se guardará como el{' '}
                            <strong>stock inicial</strong> en inventario y se
                            añadirá en el acto a la venta actual. Podrás
                            completar marca, modelo y categoría después en el
                            módulo de Inventario.
                        </p>
                    </div>

                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                            disabled={processing}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            disabled={processing}
                            className="glow-primary gap-1.5"
                        >
                            {processing ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Guardando...
                                </>
                            ) : (
                                <>
                                    <Sparkles className="h-4 w-4" />
                                    Guardar y Agregar
                                </>
                            )}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
