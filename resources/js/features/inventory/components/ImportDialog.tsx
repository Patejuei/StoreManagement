import { router } from '@inertiajs/react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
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
import { Label } from '@/components/ui/label';

export function ImportDialog({
    open,
    onClose,
    tenantPrefix,
}: {
    open: boolean;
    onClose: () => void;
    tenantPrefix: string;
}) {
    const [file, setFile] = useState<File | null>(null);
    const [processing, setProcessing] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const handleImport = (e: React.FormEvent) => {
        e.preventDefault();

        if (!file) {
            return;
        }

        setProcessing(true);
        setErrorMsg(null);

        const formData = new FormData();
        formData.append('file', file);

        router.post(`${tenantPrefix}/inventory/import`, formData, {
            forceFormData: true,
            onSuccess: () => {
                setFile(null);
                onClose();
            },
            onError: (errs) => {
                const first = Object.values(errs)[0];
                setErrorMsg(
                    first ||
                        'El archivo no pudo importarse. Verifica el formato.',
                );
            },
            onFinish: () => setProcessing(false),
        });
    };

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-sm">
                <form onSubmit={handleImport}>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <FileSpreadsheet className="h-5 w-5 text-primary" />
                            Carga Masiva de Productos
                        </DialogTitle>
                        <DialogDescription>
                            Sube un archivo Excel con el formato de la plantilla
                            para importar productos.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="my-4 space-y-4">
                        <Button
                            variant="outline"
                            size="sm"
                            asChild
                            className="w-full"
                        >
                            <a
                                href={`${tenantPrefix}/inventory/template/download`}
                            >
                                <Download className="mr-2 h-4 w-4" />
                                Descargar Plantilla
                            </a>
                        </Button>

                        <div className="rounded-xl border-2 border-dashed border-border/60 p-6 text-center">
                            <Upload className="mx-auto mb-2 h-8 w-8 text-muted-foreground/50" />
                            <Label
                                htmlFor="import-file"
                                className="cursor-pointer text-sm text-primary hover:underline"
                            >
                                Seleccionar archivo
                            </Label>
                            <input
                                id="import-file"
                                type="file"
                                accept=".xlsx,.xls,.csv"
                                className="hidden"
                                onChange={(e) => {
                                    setFile(e.target.files?.[0] || null);
                                    setErrorMsg(null);
                                }}
                            />
                            {file && (
                                <p className="mt-2 text-sm font-medium">
                                    {file.name}
                                </p>
                            )}
                        </div>

                        {errorMsg && (
                            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                                {errorMsg}
                            </p>
                        )}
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
                            disabled={!file || processing}
                            className="glow-primary"
                        >
                            {processing ? 'Importando...' : 'Importar'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
