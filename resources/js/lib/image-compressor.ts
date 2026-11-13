/**
 * Client-side image compression and resizing utility.
 * Optimizes camera / uploaded images to WebP (or JPEG fallback)
 * keeping great visual fidelity while drastically reducing file size (e.g. from 8MB to ~100KB).
 */

export interface CompressionOptions {
    maxWidth?: number;
    maxHeight?: number;
    quality?: number;
    format?: 'image/webp' | 'image/jpeg';
}

export async function compressImage(
    file: File,
    options: CompressionOptions = {}
): Promise<File> {
    const {
        maxWidth = 1000,
        maxHeight = 1000,
        quality = 0.82,
        format = 'image/webp',
    } = options;

    // If it's not an image file, return as is
    if (!file.type.startsWith('image/')) {
        return file;
    }

    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
                try {
                    let { width, height } = img;

                    if (width > maxWidth || height > maxHeight) {
                        const ratio = Math.min(maxWidth / width, maxHeight / height);
                        width = Math.round(width * ratio);
                        height = Math.round(height * ratio);
                    }

                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;

                    const ctx = canvas.getContext('2d');
                    if (!ctx) {
                        resolve(file);
                        return;
                    }

                    // Enable high quality image smoothing
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'high';

                    ctx.drawImage(img, 0, 0, width, height);

                    canvas.toBlob(
                        (blob) => {
                            if (!blob) {
                                resolve(file);
                                return;
                            }

                            // Choose extension based on mime type
                            const ext = blob.type === 'image/webp' ? '.webp' : '.jpg';
                            const baseName = file.name.replace(/\.[^/.]+$/, '');
                            const compressedFile = new File([blob], `${baseName}${ext}`, {
                                type: blob.type,
                                lastModified: Date.now(),
                            });

                            resolve(compressedFile);
                        },
                        format,
                        quality
                    );
                } catch (err) {
                    console.error('Error during image canvas compression:', err);
                    resolve(file);
                }
            };

            img.onerror = (err) => {
                console.error('Failed to load image for compression:', err);
                resolve(file);
            };

            img.src = event.target?.result as string;
        };

        reader.onerror = (err) => {
            console.error('FileReader error:', err);
            reject(err);
        };

        reader.readAsDataURL(file);
    });
}
