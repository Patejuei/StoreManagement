/**
 * Client-side image compression and resizing utility.
 * Uses createImageBitmap / ObjectURL to avoid huge base64 strings on mobile,
 * and explicitly releases canvas backing stores after compression.
 */

export interface CompressionOptions {
    maxWidth?: number;
    maxHeight?: number;
    quality?: number;
    format?: 'image/webp' | 'image/jpeg';
}

function fitDimensions(
    srcWidth: number,
    srcHeight: number,
    maxWidth: number,
    maxHeight: number,
): { width: number; height: number } {
    if (srcWidth <= maxWidth && srcHeight <= maxHeight) {
        return { width: srcWidth, height: srcHeight };
    }

    const ratio = Math.min(maxWidth / srcWidth, maxHeight / srcHeight);

    return {
        width: Math.max(1, Math.round(srcWidth * ratio)),
        height: Math.max(1, Math.round(srcHeight * ratio)),
    };
}

function loadImageElement(
    file: File,
): Promise<{ img: HTMLImageElement; objectUrl: string }> {
    return new Promise((resolve, reject) => {
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => resolve({ img, objectUrl });
        img.onerror = (err) => {
            URL.revokeObjectURL(objectUrl);
            reject(err);
        };
        img.src = objectUrl;
    });
}

function canvasToBlobAsync(
    canvas: HTMLCanvasElement,
    format: string,
    quality: number,
): Promise<Blob | null> {
    return new Promise((resolve) => {
        canvas.toBlob((blob) => resolve(blob), format, quality);
    });
}

export async function compressImage(
    file: File,
    options: CompressionOptions = {},
): Promise<File> {
    const {
        maxWidth = 1000,
        maxHeight = 1000,
        quality = 0.82,
        format = 'image/webp',
    } = options;

    if (!file.type.startsWith('image/')) {
        return file;
    }

    let bitmap: ImageBitmap | null = null;
    let imgEl: HTMLImageElement | null = null;
    let objectUrl: string | null = null;
    let canvas: HTMLCanvasElement | null = null;

    try {
        let srcWidth: number;
        let srcHeight: number;
        let source: CanvasImageSource;

        if (typeof createImageBitmap === 'function') {
            bitmap = await createImageBitmap(file);
            srcWidth = bitmap.width;
            srcHeight = bitmap.height;
            source = bitmap;
        } else {
            const loaded = await loadImageElement(file);
            imgEl = loaded.img;
            objectUrl = loaded.objectUrl;
            srcWidth = imgEl.naturalWidth || imgEl.width;
            srcHeight = imgEl.naturalHeight || imgEl.height;
            source = imgEl;
        }

        const { width, height } = fitDimensions(
            srcWidth,
            srcHeight,
            maxWidth,
            maxHeight,
        );
        canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');

        if (!ctx) {
            return file;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(source, 0, 0, width, height);

        const blob = await canvasToBlobAsync(canvas, format, quality);

        if (!blob) {
            return file;
        }

        const ext = blob.type === 'image/webp' ? '.webp' : '.jpg';
        const baseName = file.name.replace(/\.[^/.]+$/, '');

        return new File([blob], `${baseName}${ext}`, {
            type: blob.type,
            lastModified: Date.now(),
        });
    } catch {
        return file;
    } finally {
        if (canvas) {
            canvas.width = 0;
            canvas.height = 0;
        }

        if (bitmap) {
            bitmap.close();
        }

        if (imgEl) {
            imgEl.src = '';
        }

        if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
        }
    }
}
