import { router } from '@inertiajs/react';
import {
    Camera,
    Image as ImageIcon,
    Loader2,
    Package,
    Trash2,
    Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { compressImage } from '@/lib/image-compressor';
import type { Product } from '@/types';

interface ProductFormDialogProps {
    open: boolean;
    onClose: () => void;
    product: Product | null;
    tenantPrefix: string;
    canViewCosts?: boolean;
}

export function ProductFormDialog({
    open,
    onClose,
    product,
    tenantPrefix,
    canViewCosts = true,
}: ProductFormDialogProps) {
    const [form, setForm] = useState({
        name: '',
        brand: '',
        model: '',
        category: '',
        description: '',
        price: 0,
        cost_price: 0,
        stock: 0,
        critical_stock: 1,
        sku: '',
        unit_type: 'unit' as 'unit' | 'kg' | 'lt',
        is_active: true,
    });
    const [stockDraft, setStockDraft] = useState('0');
    const [criticalStockDraft, setCriticalStockDraft] = useState('1');
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [removeImage, setRemoveImage] = useState(false);
    const [compressing, setCompressing] = useState(false);
    const [compressStats, setCompressStats] = useState<string | null>(null);
    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const cameraInputRef = useRef<HTMLInputElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const objectUrlRef = useRef<string | null>(null);
    const compressionRunRef = useRef(0);

    const revokeObjectUrl = () => {
        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
            objectUrlRef.current = null;
        }
    };

    useEffect(() => {
        return () => {
            compressionRunRef.current += 1;
            revokeObjectUrl();
        };
    }, []);

    useEffect(() => {
        compressionRunRef.current += 1;
        revokeObjectUrl();

        if (product) {
            setForm({
                name: product.name,
                brand: product.brand || '',
                model: product.model || '',
                category: product.category || '',
                description: product.description || '',
                price: product.price,
                cost_price: product.cost_price ?? 0,
                stock: product.stock,
                critical_stock: product.critical_stock,
                sku: product.sku || '',
                unit_type: product.unit_type || 'unit',
                is_active: product.is_active,
            });
            setImagePreview(
                product.image_url ||
                    (product.image ? `/storage/${product.image}` : null),
            );
            setStockDraft(String(product.stock));
            setCriticalStockDraft(String(product.critical_stock));
        } else {
            setForm({
                name: '',
                brand: '',
                model: '',
                category: '',
                description: '',
                price: 0,
                cost_price: 0,
                stock: 0,
                critical_stock: 1,
                sku: '',
                unit_type: 'unit',
                is_active: true,
            });
            setImagePreview(null);
            setStockDraft('0');
            setCriticalStockDraft('1');
        }

        setImageFile(null);
        setRemoveImage(false);
        setCompressing(false);
        setCompressStats(null);
        setErrors({});
    }, [product, open]);

    const handleImageSelected = async (
        e: React.ChangeEvent<HTMLInputElement>,
    ) => {
        const input = e.target;
        const file = input.files?.[0];
        input.value = '';

        if (!file) {
            return;
        }

        const runId = ++compressionRunRef.current;

        try {
            setCompressing(true);
            const originalSize = file.size;
            const compressed = await compressImage(file, {
                maxWidth: 1000,
                maxHeight: 1000,
                quality: 0.82,
            });

            if (runId !== compressionRunRef.current) {
                return;
            }

            revokeObjectUrl();
            const previewUrl = URL.createObjectURL(compressed);
            objectUrlRef.current = previewUrl;

            setImageFile(compressed);
            setImagePreview(previewUrl);
            setRemoveImage(false);

            const compressedKb = Math.round(compressed.size / 1024);
            const savedPercent = Math.max(
                0,
                Math.round((1 - compressed.size / originalSize) * 100),
            );
            setCompressStats(`${compressedKb} KB (${savedPercent}% ahorro)`);
        } catch {
            if (runId !== compressionRunRef.current) {
                return;
            }

            revokeObjectUrl();
            const fallbackUrl = URL.createObjectURL(file);
            objectUrlRef.current = fallbackUrl;
            setImageFile(file);
            setImagePreview(fallbackUrl);
        } finally {
            if (runId === compressionRunRef.current) {
                setCompressing(false);
            }
        }
    };

    const handleRemoveImage = () => {
        revokeObjectUrl();
        setImageFile(null);
        setImagePreview(null);
        setRemoveImage(true);
        setCompressStats(null);

        if (cameraInputRef.current) {
            cameraInputRef.current.value = '';
        }

        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (processing || compressing) {
            return;
        }

        setProcessing(true);
        setErrors({});

        const formData = new FormData();
        formData.append('name', form.name);
        formData.append('brand', form.brand);
        formData.append('model', form.model);
        formData.append('category', form.category);
        formData.append('description', form.description);
        formData.append('price', String(form.price));

        if (canViewCosts) {
            formData.append('cost_price', String(form.cost_price));
        }

        formData.append('stock', String(form.stock));
        formData.append('critical_stock', String(form.critical_stock));
        formData.append('sku', form.sku);
        formData.append('unit_type', form.unit_type);
        formData.append('is_active', form.is_active ? '1' : '0');

        if (imageFile) {
            formData.append('image', imageFile);
        } else if (removeImage) {
            formData.append('remove_image', '1');
        }

        const targetUrl = product
            ? `${tenantPrefix}/inventory/${product.id}`
            : `${tenantPrefix}/inventory`;

        if (product) {
            formData.append('_method', 'put');
        }

        router.post(targetUrl, formData, {
            forceFormData: true,
            onSuccess: () => {
                onClose();
            },
            onError: (errs) => {
                setErrors(errs as Record<string, string>);
            },
            onFinish: () => setProcessing(false),
        });
    };

    const update = (field: string, value: unknown) =>
        setForm((prev) => ({ ...prev, [field]: value }));

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-lg">
                <form onSubmit={handleSubmit}>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Package className="h-5 w-5 text-primary" />
                            {product ? 'Editar Producto' : 'Nuevo Producto'}
                        </DialogTitle>
                    </DialogHeader>

                    <div className="my-4 grid max-h-[68dvh] gap-4 overflow-y-auto pr-1">
                        {/* Image section */}
                        <div className="rounded-xl border border-border/50 bg-muted/20 p-3 sm:p-4">
                            <Label className="text-xs font-semibold text-foreground">
                                Foto del Producto
                            </Label>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                                Puedes tomarla con la cámara del celular o subir
                                un archivo. Se optimiza automáticamente en WebP.
                            </p>

                            <div className="mt-3 flex items-center gap-3.5">
                                <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/60 bg-muted/50">
                                    {compressing ? (
                                        <Loader2 className="h-6 w-6 animate-spin text-primary" />
                                    ) : imagePreview ? (
                                        <img
                                            src={imagePreview}
                                            alt="Vista previa del producto"
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        <ImageIcon className="h-7 w-7 text-muted-foreground/40" />
                                    )}
                                </div>

                                <div className="flex-1 space-y-2">
                                    <div className="flex flex-wrap gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() =>
                                                cameraInputRef.current?.click()
                                            }
                                            className="h-8 gap-1.5 border-primary/40 text-xs text-primary hover:bg-primary/10"
                                            disabled={compressing}
                                        >
                                            <Camera className="h-3.5 w-3.5" />
                                            Tomar foto
                                        </Button>

                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() =>
                                                fileInputRef.current?.click()
                                            }
                                            className="h-8 gap-1.5 text-xs"
                                            disabled={compressing}
                                        >
                                            <Upload className="h-3.5 w-3.5" />
                                            Subir imagen
                                        </Button>

                                        {imagePreview && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={handleRemoveImage}
                                                className="h-8 text-xs text-destructive hover:bg-destructive/10"
                                                disabled={compressing}
                                            >
                                                <Trash2 className="mr-1 h-3.5 w-3.5" />
                                                Quitar
                                            </Button>
                                        )}
                                    </div>

                                    <input
                                        ref={cameraInputRef}
                                        type="file"
                                        accept="image/*"
                                        capture="environment"
                                        className="hidden"
                                        onChange={handleImageSelected}
                                    />
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={handleImageSelected}
                                    />

                                    {compressStats && (
                                        <p className="text-[11px] font-medium text-emerald-500">
                                            ✓ Foto procesada: {compressStats}
                                        </p>
                                    )}
                                    {errors.image && (
                                        <p className="text-xs text-destructive">
                                            {errors.image}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div className="sm:col-span-2">
                                <Label htmlFor="prod-name">Nombre *</Label>
                                <Input
                                    id="prod-name"
                                    value={form.name}
                                    onChange={(e) =>
                                        update('name', e.target.value)
                                    }
                                    className="mt-1"
                                />
                                {errors.name && (
                                    <p className="mt-1 text-xs text-destructive">
                                        {errors.name}
                                    </p>
                                )}
                            </div>
                            <div>
                                <Label htmlFor="prod-brand">Marca</Label>
                                <Input
                                    id="prod-brand"
                                    value={form.brand}
                                    onChange={(e) =>
                                        update('brand', e.target.value)
                                    }
                                    className="mt-1"
                                />
                            </div>
                            <div>
                                <Label htmlFor="prod-model">Modelo</Label>
                                <Input
                                    id="prod-model"
                                    value={form.model}
                                    onChange={(e) =>
                                        update('model', e.target.value)
                                    }
                                    className="mt-1"
                                />
                            </div>
                            <div>
                                <Label htmlFor="prod-category">Categoría</Label>
                                <Input
                                    id="prod-category"
                                    value={form.category}
                                    onChange={(e) =>
                                        update('category', e.target.value)
                                    }
                                    className="mt-1"
                                />
                            </div>
                            <div>
                                <Label htmlFor="prod-sku">
                                    SKU (Código de Barras)
                                </Label>
                                <Input
                                    id="prod-sku"
                                    value={form.sku}
                                    onChange={(e) =>
                                        update('sku', e.target.value)
                                    }
                                    className="mt-1"
                                />
                                {errors.sku && (
                                    <p className="mt-1 text-xs text-destructive">
                                        {errors.sku}
                                    </p>
                                )}
                            </div>
                            <div>
                                <Label htmlFor="prod-price">
                                    Precio Venta (CLP) *
                                </Label>
                                <Input
                                    id="prod-price"
                                    type="number"
                                    inputMode="numeric"
                                    value={form.price || ''}
                                    onChange={(e) =>
                                        update(
                                            'price',
                                            parseInt(e.target.value, 10) || 0,
                                        )
                                    }
                                    onFocus={(e) => e.target.select()}
                                    className="mt-1"
                                />
                                {errors.price && (
                                    <p className="mt-1 text-xs text-destructive">
                                        {errors.price}
                                    </p>
                                )}
                            </div>
                            {canViewCosts && (
                                <div>
                                    <Label htmlFor="prod-cost-price">
                                        Costo (CLP)
                                    </Label>
                                    <Input
                                        id="prod-cost-price"
                                        type="number"
                                        inputMode="numeric"
                                        value={form.cost_price || ''}
                                        onChange={(e) =>
                                            update(
                                                'cost_price',
                                                parseInt(e.target.value, 10) ||
                                                    0,
                                            )
                                        }
                                        onFocus={(e) => e.target.select()}
                                        className="mt-1"
                                    />
                                </div>
                            )}
                            <div>
                                <Label htmlFor="prod-unit-type">
                                    Unidad de Venta
                                </Label>
                                <select
                                    id="prod-unit-type"
                                    value={form.unit_type}
                                    onChange={(e) =>
                                        update(
                                            'unit_type',
                                            e.target.value as
                                                | 'unit'
                                                | 'kg'
                                                | 'lt',
                                        )
                                    }
                                    className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                                >
                                    <option value="unit">Unidad (un)</option>
                                    <option value="kg">Kilogramo (kg)</option>
                                    <option value="lt">Litro (lt)</option>
                                </select>
                            </div>
                            <div>
                                <Label htmlFor="prod-stock">Stock *</Label>
                                <Input
                                    id="prod-stock"
                                    type="text"
                                    inputMode="decimal"
                                    value={stockDraft}
                                    onChange={(e) => {
                                        const raw = e.target.value.replace(
                                            ',',
                                            '.',
                                        );

                                        if (!/^\d*\.?\d{0,3}$/.test(raw)) {
                                            return;
                                        }

                                        setStockDraft(raw);
                                        const parsed = parseFloat(raw);
                                        update(
                                            'stock',
                                            Number.isFinite(parsed)
                                                ? parsed
                                                : 0,
                                        );
                                    }}
                                    onFocus={(e) => e.target.select()}
                                    className="mt-1"
                                />
                                {errors.stock && (
                                    <p className="mt-1 text-xs text-destructive">
                                        {errors.stock}
                                    </p>
                                )}
                            </div>
                            <div>
                                <Label htmlFor="prod-critical-stock">
                                    Stock Crítico
                                </Label>
                                <Input
                                    id="prod-critical-stock"
                                    type="text"
                                    inputMode="decimal"
                                    value={criticalStockDraft}
                                    onChange={(e) => {
                                        const raw = e.target.value.replace(
                                            ',',
                                            '.',
                                        );

                                        if (!/^\d*\.?\d{0,3}$/.test(raw)) {
                                            return;
                                        }

                                        setCriticalStockDraft(raw);
                                        const parsed = parseFloat(raw);
                                        update(
                                            'critical_stock',
                                            Number.isFinite(parsed)
                                                ? parsed
                                                : 0,
                                        );
                                    }}
                                    onFocus={(e) => e.target.select()}
                                    className="mt-1"
                                />
                            </div>
                            <div className="flex items-center gap-2 pt-4 sm:col-span-2">
                                <Checkbox
                                    checked={form.is_active}
                                    onCheckedChange={(v) =>
                                        update('is_active', !!v)
                                    }
                                    id="is-active"
                                />
                                <Label htmlFor="is-active">
                                    Producto activo
                                </Label>
                            </div>
                        </div>
                        <div>
                            <Label htmlFor="prod-description">
                                Descripción
                            </Label>
                            <textarea
                                id="prod-description"
                                value={form.description}
                                onChange={(e) =>
                                    update('description', e.target.value)
                                }
                                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                rows={3}
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            disabled={processing || compressing}
                            className="glow-primary"
                        >
                            {processing
                                ? 'Guardando...'
                                : product
                                  ? 'Actualizar'
                                  : 'Crear Producto'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
