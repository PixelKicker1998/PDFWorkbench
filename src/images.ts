import { PDFDocument } from 'pdf-lib';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { pdfjs } from './engine';
import { originalImage } from './image-pdf';
import type { WorkDoc } from './model';
export type EmbeddedImage = {
    id: string;
    source: string;
    reference?: string;
    width: number;
    height: number;
    pages: number[];
    uses: number;
    png: Blob;
    url: string;
    jpeg?: Uint8Array;
    color: string;
    transparency: boolean;
    compressedSize?: number;
};
type DecodedImage = {
    width: number;
    height: number;
    kind?: number;
    data?: Uint8Array | Uint8ClampedArray;
    bitmap?: ImageBitmap;
    ref?: string;
};
function getObject(page: PDFPageProxy, id: string, signal: AbortSignal): Promise<DecodedImage> {
    return new Promise((resolve, reject) => {
        const objects = id.startsWith('g_') ? page.commonObjs : page.objs;
        const cancel = () => { clearTimeout(timer); signal.removeEventListener('abort', cancel); reject(new DOMException('Abgebrochen', 'AbortError')); };
        const timer = setTimeout(() => { signal.removeEventListener('abort', cancel); reject(Error('Das Bild konnte nicht innerhalb von 30 Sekunden dekodiert werden.')); }, 30000);
        if (signal.aborted) {
            cancel();
            return;
        }
        signal.addEventListener('abort', cancel, { once: true });
        try {
            objects.get(id, (value: DecodedImage) => { clearTimeout(timer); signal.removeEventListener('abort', cancel); value ? resolve(value) : reject(Error('Bild konnte nicht dekodiert werden.')); });
        }
        catch (error) {
            clearTimeout(timer);
            signal.removeEventListener('abort', cancel);
            reject(error);
        }
    });
}
export async function imageBlob(image: DecodedImage): Promise<Blob> {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d')!;
    if (image.bitmap)
        ctx.drawImage(image.bitmap, 0, 0);
    else if (image.data) {
        const rgba = new Uint8ClampedArray(image.width * image.height * 4), data = image.data;
        if (image.kind === pdfjs.ImageKind.RGBA_32BPP)
            rgba.set(data);
        else if (image.kind === pdfjs.ImageKind.RGB_24BPP) {
            for (let i = 0, p = 0; i < data.length; i += 3, p += 4) {
                rgba[p] = data[i];
                rgba[p + 1] = data[i + 1];
                rgba[p + 2] = data[i + 2];
                rgba[p + 3] = 255;
            }
        }
        else {
            const stride = Math.ceil(image.width / 8);
            for (let y = 0; y < image.height; y++)
                for (let x = 0; x < image.width; x++) {
                    const value = (data[y * stride + (x >> 3)] >> (7 - (x & 7))) & 1;
                    const p = (y * image.width + x) * 4;
                    rgba[p] = rgba[p + 1] = rgba[p + 2] = value ? 255 : 0;
                    rgba[p + 3] = 255;
                }
        }
        ctx.putImageData(new ImageData(rgba, image.width, image.height), 0, 0);
    }
    else
        throw Error('Dieses Rasterbild konnte nicht dekodiert werden.');
    try {
        return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('PNG-Export fehlgeschlagen.')), 'image/png'));
    }
    finally {
        canvas.width = 0;
        canvas.height = 0;
    }
}
export async function extractImages(doc: WorkDoc, pdfs: Map<string, PDFDocumentProxy>, signal: AbortSignal, onProgress: (value: string) => void, onImage: (image: EmbeddedImage) => void) {
    const found = new Map<string, EmbeddedImage>();
    const sources = new Map<string, PDFDocument>();
    let failures = 0;
    for (let pageIndex = 0; pageIndex < doc.pages.length; pageIndex++) {
        signal.throwIfAborted();
        const reference = doc.pages[pageIndex];
        if (reference.blank)
            continue;
        onProgress(`Seite ${pageIndex + 1} von ${doc.pages.length} wird nach Bildern durchsucht …`);
        const pdf = pdfs.get(reference.source);
        if (!pdf)
            throw Error('Das Dokument wird noch geladen. Bitte kurz warten.');
        const page = await pdf.getPage(reference.index + 1);
        const operators = await page.getOperatorList();
        for (let i = 0; i < operators.fnArray.length; i++) {
            signal.throwIfAborted();
            const op = operators.fnArray[i], args = operators.argsArray[i];
            let decoded: DecodedImage | undefined;
            let repetitions = 1;
            try {
                if (op === pdfjs.OPS.paintImageXObject || op === pdfjs.OPS.paintImageXObjectRepeat) {
                    decoded = await getObject(page, args[0], signal);
                    if (op === pdfjs.OPS.paintImageXObjectRepeat)
                        repetitions = (args[3]?.length || 2) / 2;
                }
                else if (op === pdfjs.OPS.paintInlineImageXObject)
                    decoded = args[0];
                else
                    continue;
                if (!decoded)
                    continue;
                const id = decoded.ref ? `${reference.source}:${decoded.ref}` : `${reference.source}:${reference.index}:inline:${i}`;
                const existing = found.get(id);
                if (existing) {
                    existing.uses += repetitions;
                    if (!existing.pages.includes(pageIndex + 1))
                        existing.pages.push(pageIndex + 1);
                    onImage({ ...existing });
                    continue;
                }
                let source = sources.get(reference.source);
                if (!source) {
                    source = await PDFDocument.load(doc.sources.find(s => s.id === reference.source)!.bytes);
                    sources.set(reference.source, source);
                }
                const metadata = decoded.ref ? originalImage(source, decoded.ref) : undefined;
                const png = await imageBlob(decoded);
                signal.throwIfAborted();
                const image: EmbeddedImage = { id, source: reference.source, reference: decoded.ref, width: decoded.width, height: decoded.height, pages: [pageIndex + 1], uses: repetitions, png, url: URL.createObjectURL(png), jpeg: metadata?.jpeg, color: metadata?.color || 'RGB (dekodiert)', transparency: metadata?.transparency || false, compressedSize: metadata?.compressedSize };
                found.set(id, image);
                onImage(image);
            }
            catch (error) {
                signal.throwIfAborted();
                failures++;
                console.warn('Bildextraktion:', error);
            }
        }
    }
    return { failures, count: found.size };
}
