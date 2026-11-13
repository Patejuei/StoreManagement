import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, X, Zap, ZapOff, AlertCircle } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface BarcodeScannerModalProps {
    open: boolean;
    onClose: () => void;
    onScan: (barcode: string) => void;
}

const SUPPORTED_FORMATS = [
    Html5QrcodeSupportedFormats.EAN_13,
    Html5QrcodeSupportedFormats.EAN_8,
    Html5QrcodeSupportedFormats.CODE_128,
    Html5QrcodeSupportedFormats.CODE_39,
    Html5QrcodeSupportedFormats.UPC_A,
    Html5QrcodeSupportedFormats.UPC_E,
    Html5QrcodeSupportedFormats.QR_CODE,
];

export function BarcodeScannerModal({ open, onClose, onScan }: BarcodeScannerModalProps) {
    const scannerRef = useRef<Html5Qrcode | null>(null);
    const [isScanning, setIsScanning] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [torchOn, setTorchOn] = useState(false);
    const [hasTorch, setHasTorch] = useState(false);
    const containerId = 'barcode-scanner-viewport';

    useEffect(() => {
        if (!open) {
            stopScanner();
            return;
        }

        let isMounted = true;
        setErrorMsg(null);
        setTorchOn(false);

        const initScanner = async () => {
            // Short delay to ensure DOM element is mounted in DialogContent
            await new Promise((r) => setTimeout(r, 200));
            if (!isMounted) return;

            const element = document.getElementById(containerId);
            if (!element) return;

            try {
                const scanner = new Html5Qrcode(containerId, {
                    formatsToSupport: SUPPORTED_FORMATS,
                    verbose: false,
                });
                scannerRef.current = scanner;

                const config = {
                    fps: 15,
                    qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
                        const width = Math.floor(viewfinderWidth * 0.85);
                        const height = Math.floor(Math.min(viewfinderHeight * 0.45, 200));
                        return { width, height };
                    },
                    aspectRatio: 1.0,
                };

                await scanner.start(
                    { facingMode: 'environment' },
                    config,
                    (decodedText) => {
                        // Vibrate if supported
                        if (navigator.vibrate) {
                            try {
                                navigator.vibrate(80);
                            } catch {
                                // Ignore vibration error
                            }
                        }

                        // Stop scanning and deliver result
                        stopScanner().then(() => {
                            onScan(decodedText.trim());
                            onClose();
                        });
                    },
                    () => {
                        // Frame scanning without match, ignore
                    }
                );

                if (isMounted) {
                    setIsScanning(true);

                    // Check torch capabilities
                    try {
                        const capabilities = scanner.getRunningTrackCapabilities();
                        if (capabilities && 'torch' in capabilities) {
                            setHasTorch(true);
                        }
                    } catch {
                        setHasTorch(false);
                    }
                }
            } catch (err: unknown) {
                console.error('Camera barcode scanner error:', err);
                if (isMounted) {
                    setErrorMsg(
                        'No se pudo acceder a la cámara. Asegúrate de otorgar permisos de cámara en tu navegador.'
                    );
                }
            }
        };

        initScanner();

        return () => {
            isMounted = false;
            stopScanner();
        };
    }, [open]);

    const stopScanner = async () => {
        if (scannerRef.current) {
            try {
                if (scannerRef.current.isScanning) {
                    await scannerRef.current.stop();
                }
                scannerRef.current.clear();
            } catch (err) {
                console.error('Error stopping scanner:', err);
            } finally {
                scannerRef.current = null;
                setIsScanning(false);
                setTorchOn(false);
                setHasTorch(false);
            }
        }
    };

    const toggleTorch = async () => {
        if (!scannerRef.current || !isScanning) return;
        try {
            const nextState = !torchOn;
            await scannerRef.current.applyVideoConstraints({
                // @ts-expect-error torch is valid in MediaTrackConstraints for mobile Chrome/Edge
                advanced: [{ torch: nextState }],
            });
            setTorchOn(nextState);
        } catch (err) {
            console.error('Failed to toggle torch:', err);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
            <DialogContent className="sm:max-w-md p-4 sm:p-6 overflow-hidden">
                <DialogHeader className="pb-2">
                    <DialogTitle className="flex items-center justify-between text-lg">
                        <span className="flex items-center gap-2">
                            <Camera className="h-5 w-5 text-primary" />
                            Escanear Código de Barras
                        </span>
                        {hasTorch && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={toggleTorch}
                                className="h-8 px-2.5 text-xs gap-1"
                            >
                                {torchOn ? (
                                    <>
                                        <Zap className="h-4 w-4 text-amber-500 fill-amber-500" />
                                        Flash On
                                    </>
                                ) : (
                                    <>
                                        <ZapOff className="h-4 w-4 text-muted-foreground" />
                                        Flash Off
                                    </>
                                )}
                            </Button>
                        )}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Apunta la cámara al código de barras del producto.
                    </DialogDescription>
                </DialogHeader>

                <div className="relative w-full rounded-xl overflow-hidden bg-black aspect-square flex items-center justify-center border border-border/60">
                    <div id={containerId} className="w-full h-full" />

                    {/* Guiding reticle overlay */}
                    {isScanning && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                            <div className="relative w-[85%] h-[40%] rounded-lg border-2 border-primary/80 shadow-[0_0_15px_rgba(234,179,8,0.3)] animate-pulse flex items-center justify-center">
                                <div className="w-full h-[2px] bg-red-500/80 shadow-[0_0_8px_rgba(239,68,68,0.8)]" />
                            </div>
                        </div>
                    )}

                    {errorMsg && (
                        <div className="absolute inset-4 flex flex-col items-center justify-center p-4 bg-background/90 rounded-lg text-center gap-2 z-10">
                            <AlertCircle className="h-8 w-8 text-destructive" />
                            <p className="text-sm font-medium text-foreground">{errorMsg}</p>
                            <Button variant="outline" size="sm" onClick={onClose} className="mt-2">
                                Cerrar
                            </Button>
                        </div>
                    )}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                    <Button variant="outline" onClick={onClose}>
                        <X className="h-4 w-4 mr-1.5" />
                        Cancelar
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
