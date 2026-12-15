import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { AlertCircle, Camera, X, Zap, ZapOff } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';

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

function stopVideoTracksInElement(containerId: string): void {
    const container = document.getElementById(containerId);

    if (!container) {
        return;
    }

    const videos = container.querySelectorAll('video');
    videos.forEach((video) => {
        const stream = video.srcObject as MediaStream | null;

        if (stream) {
            stream.getTracks().forEach((track) => track.stop());
            video.srcObject = null;
        }
    });
}

async function safelyStopScanner(
    scanner: Html5Qrcode | null,
    containerId: string,
): Promise<void> {
    if (!scanner) {
        stopVideoTracksInElement(containerId);

        return;
    }

    try {
        if (scanner.isScanning) {
            await scanner.stop();
        }

        scanner.clear();
    } catch {
        // Ignore teardown errors when camera already stopped
    } finally {
        stopVideoTracksInElement(containerId);
    }
}

export function BarcodeScannerModal({
    open,
    onClose,
    onScan,
}: BarcodeScannerModalProps) {
    const rawId = useId();
    const containerId = `barcode-scanner-${rawId.replace(/:/g, '')}`;
    const scannerRef = useRef<Html5Qrcode | null>(null);
    const hasScannedRef = useRef(false);
    const onScanRef = useRef(onScan);
    const onCloseRef = useRef(onClose);

    useEffect(() => {
        onScanRef.current = onScan;
        onCloseRef.current = onClose;
    }, [onScan, onClose]);

    const [isScanning, setIsScanning] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [torchOn, setTorchOn] = useState(false);
    const [hasTorch, setHasTorch] = useState(false);

    useEffect(() => {
        if (!open) {
            return;
        }

        let cancelled = false;
        let localScanner: Html5Qrcode | null = null;
        hasScannedRef.current = false;

        const initScanner = async () => {
            await new Promise((resolve) => setTimeout(resolve, 180));

            if (cancelled) {
                return;
            }

            const element = document.getElementById(containerId);

            if (!element) {
                return;
            }

            try {
                localScanner = new Html5Qrcode(containerId, {
                    formatsToSupport: SUPPORTED_FORMATS,
                    verbose: false,
                });
                scannerRef.current = localScanner;

                const config = {
                    fps: 15,
                    qrbox: (
                        viewfinderWidth: number,
                        viewfinderHeight: number,
                    ) => {
                        const width = Math.floor(viewfinderWidth * 0.85);
                        const height = Math.floor(
                            Math.min(viewfinderHeight * 0.45, 200),
                        );

                        return { width, height };
                    },
                    aspectRatio: 1.0,
                };

                await localScanner.start(
                    { facingMode: 'environment' },
                    config,
                    (decodedText) => {
                        if (hasScannedRef.current || cancelled) {
                            return;
                        }

                        hasScannedRef.current = true;

                        if (navigator.vibrate) {
                            try {
                                navigator.vibrate(80);
                            } catch {
                                // Ignore vibration error
                            }
                        }

                        const active = scannerRef.current;
                        scannerRef.current = null;
                        void safelyStopScanner(active, containerId).then(() => {
                            setIsScanning(false);
                            setTorchOn(false);
                            setHasTorch(false);
                            onScanRef.current(decodedText.trim());
                            onCloseRef.current();
                        });
                    },
                    () => {
                        // Frame scanning without match
                    },
                );

                // If closed or unmounted while start() was pending, stop immediately to avoid MediaStream leak
                if (cancelled) {
                    scannerRef.current = null;
                    await safelyStopScanner(localScanner, containerId);

                    return;
                }

                setIsScanning(true);

                try {
                    const capabilities =
                        localScanner.getRunningTrackCapabilities();

                    if (capabilities && 'torch' in capabilities) {
                        setHasTorch(true);
                    }
                } catch {
                    setHasTorch(false);
                }
            } catch {
                if (!cancelled) {
                    setErrorMsg(
                        'No se pudo acceder a la cámara. Asegúrate de otorgar permisos de cámara en tu navegador.',
                    );
                }

                await safelyStopScanner(localScanner, containerId);
                scannerRef.current = null;
            }
        };

        void initScanner();

        return () => {
            cancelled = true;
            const active = scannerRef.current;
            scannerRef.current = null;
            setIsScanning(false);
            setTorchOn(false);
            setHasTorch(false);
            void safelyStopScanner(active, containerId);
        };
    }, [open, containerId]);

    const toggleTorch = async () => {
        if (!scannerRef.current || !isScanning) {
            return;
        }

        try {
            const nextState = !torchOn;
            await scannerRef.current.applyVideoConstraints({
                // @ts-expect-error torch is valid in MediaTrackConstraints for mobile Chrome/Edge
                advanced: [{ torch: nextState }],
            });
            setTorchOn(nextState);
        } catch {
            // Ignore unsupported torch toggle
        }
    };

    return (
        <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
            <DialogContent className="overflow-hidden p-4 sm:max-w-md sm:p-6">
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
                                className="h-8 gap-1 px-2.5 text-xs"
                            >
                                {torchOn ? (
                                    <>
                                        <Zap className="h-4 w-4 fill-amber-500 text-amber-500" />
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

                <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-border/60 bg-black">
                    <div id={containerId} className="h-full w-full" />

                    {isScanning && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                            <div className="relative flex h-[40%] w-[85%] animate-pulse items-center justify-center rounded-lg border-2 border-primary/80 shadow-[0_0_15px_rgba(234,179,8,0.3)]">
                                <div className="h-[2px] w-full bg-red-500/80 shadow-[0_0_8px_rgba(239,68,68,0.8)]" />
                            </div>
                        </div>
                    )}

                    {errorMsg && (
                        <div className="absolute inset-4 z-10 flex flex-col items-center justify-center gap-2 rounded-lg bg-background/90 p-4 text-center">
                            <AlertCircle className="h-8 w-8 text-destructive" />
                            <p className="text-sm font-medium text-foreground">
                                {errorMsg}
                            </p>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={onClose}
                                className="mt-2"
                            >
                                Cerrar
                            </Button>
                        </div>
                    )}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                    <Button variant="outline" onClick={onClose}>
                        <X className="mr-1.5 h-4 w-4" />
                        Cancelar
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
