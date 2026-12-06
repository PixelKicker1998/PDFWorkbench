// Keep viewer and worker on the same compatibility build (Safari/iOS included).
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { PageRef, Source } from './model';
import { PDFDocument } from 'pdf-lib';
import { annotationTextRaster } from './annotations';
import type { LayoutOptions } from './layout';
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
export { pdfjs };
export function runPdfWorker(payload: unknown, signal?: AbortSignal): Promise<Uint8Array> {
    return new Promise((resolve, reject) => {
        const worker = new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' });
        const clean = () => { signal?.removeEventListener('abort', cancel); worker.terminate(); };
        const cancel = () => { clean(); reject(new DOMException('Abgebrochen', 'AbortError')); };
        if (signal?.aborted) {
            cancel();
            return;
        }
        signal?.addEventListener('abort', cancel, { once: true });
        worker.onmessage = e => { clean(); e.data.error ? reject(Error(e.data.error)) : resolve(e.data.bytes); };
        worker.onerror = () => { clean(); reject(Error('PDF-Worker konnte nicht ausgeführt werden.')); };
        worker.postMessage(payload);
    });
}
export async function prepareAnnotatedPages(sources: Source[], pages: PageRef[]) {
    const loaded = new Map<string, PDFDocument>();
    return Promise.all(pages.map(async reference => {
        if (!reference.annotations?.some(a => a.text&&['text','note','stamp','watermark'].includes(a.kind))) return reference;
        let width=595.28,height=841.89;
        if(!reference.blank){let source=loaded.get(reference.source);if(!source){source=await PDFDocument.load(sources.find(s=>s.id===reference.source)!.bytes);loaded.set(reference.source,source);}const page=source.getPage(reference.index),box=page.getCropBox(),rotation=page.getRotation().angle+reference.rotation;const margin=(reference.crop||0)*72/25.4; width=(rotation%180?box.height:box.width)-2*margin;height=(rotation%180?box.width:box.height)-2*margin;}
        return {...reference,annotations:await Promise.all(reference.annotations.map(async a=>a.text&&['text','note','stamp','watermark'].includes(a.kind)?{...a,textRaster:await annotationTextRaster(a,1190.56,1190.56*height/width)}:a))};
    }));
}
export async function exportPdf(sources: Source[], pages: PageRef[], signal?: AbortSignal) { signal?.throwIfAborted(); const prepared=await prepareAnnotatedPages(sources,pages);signal?.throwIfAborted();return runPdfWorker({ sources, pages:prepared }, signal); }
export async function exportLayout(sources: Source[], pages: PageRef[], options:LayoutOptions, signal?:AbortSignal){signal?.throwIfAborted();const prepared=await prepareAnnotatedPages(sources,pages);signal?.throwIfAborted();return runPdfWorker({kind:'layout',sources,pages:prepared,options},signal);}
export function replacePdfImage(bytes: Uint8Array, reference: string, replacement: Uint8Array, mime: string, signal?: AbortSignal) { return runPdfWorker({ kind: 'replace-image', bytes, reference, replacement, mime }, signal); }
export async function download(bytes: Uint8Array, name: string, type = 'application/pdf') {
    const blob = new Blob([new Uint8Array(bytes)], { type });
    const win = window as typeof window & {
        showSaveFilePicker?: (options: unknown) => Promise<{
            createWritable: () => Promise<{
                write: (b: Blob) => Promise<void>;
                close: () => Promise<void>;
            }>;
        }>;
    };
    if (win.showSaveFilePicker) {
        try {
            const handle = await win.showSaveFilePicker({ suggestedName: name });
            const writable = await handle.createWritable();
            await writable.write(blob);
            await writable.close();
            return true;
        }
        catch (e) {
            if (e instanceof DOMException && e.name === 'AbortError')
                return false;
        }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return true;
}
