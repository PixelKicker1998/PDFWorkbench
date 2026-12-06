import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { pdfjs } from './engine';
import { blankPageSize } from './model';
import { paintCanvasAnnotations } from './annotations';
import type { WorkDoc, PageRef } from './model';
export const pdfOptions = { cMapUrl: `${import.meta.env.BASE_URL}cmaps/`, cMapPacked: true, standardFontDataUrl: `${import.meta.env.BASE_URL}standard_fonts/`, wasmUrl: `${import.meta.env.BASE_URL}wasm/` };
export function usePdfSources(docs: WorkDoc[], onError: (error: unknown) => void) {
    const cache = useRef(new Map<string, {
        task: ReturnType<typeof pdfjs.getDocument>;
        pdf?: PDFDocumentProxy;
    }>());
    const [pdfs, setPdfs] = useState(new Map<string, PDFDocumentProxy>());
    const report = useRef(onError);
    report.current = onError;
    useEffect(() => {
        const retained = new Set(docs.flatMap(d => [...d.pages, ...d.past.flatMap(s => s.pages), ...d.future.flatMap(s => s.pages)].map(p => p.source)));
        for (const [id, entry] of cache.current) {
            if (!retained.has(id)) {
                cache.current.delete(id);
                void entry.task.destroy();
            }
        }
        const needed = new Set(docs.flatMap(d => d.pages.map(p => p.source)));
        for (const source of docs.flatMap(d => d.sources)) {
            if (!needed.has(source.id) || cache.current.has(source.id))
                continue;
            const task = pdfjs.getDocument({ data: source.bytes.slice(), ...pdfOptions });
            const entry: {
                task: typeof task;
                pdf?: PDFDocumentProxy;
            } = { task };
            cache.current.set(source.id, entry);
            task.promise.then(pdf => { if (cache.current.get(source.id) !== entry)
                return; entry.pdf = pdf; setPdfs(new Map([...cache.current].flatMap(([id, e]) => e.pdf ? [[id, e.pdf] as const] : []))); }).catch(error => { if (cache.current.get(source.id) === entry)
                report.current(error); });
        }
        setPdfs(new Map([...cache.current].flatMap(([id, e]) => e.pdf ? [[id, e.pdf] as const] : [])));
    }, [docs]);
    useEffect(() => () => { for (const entry of cache.current.values())
        void entry.task.destroy(); cache.current.clear(); }, []);
    return pdfs;
}
export function pageViewport(page: PDFPageProxy, reference: PageRef, width?: number, scale = 1) {
    const rotation = (page.rotate + reference.rotation) % 360;
    const base = page.getViewport({ scale: 1, rotation });
    const margin = (reference.crop || 0) * 72 / 25.4;
    if (2 * margin >= Math.min(base.width, base.height))
        throw Error('Der Zuschnitt ist größer als die Seite.');
    const factor = width ? width / (base.width - 2 * margin) : scale;
    const viewport = page.getViewport({ scale: factor, rotation, offsetX: -margin * factor, offsetY: -margin * factor });
    viewport.width -= 2 * margin * factor;
    viewport.height -= 2 * margin * factor;
    return viewport;
}
export async function renderPagePng(pdf: PDFDocumentProxy | undefined, reference: PageRef, dpi: number, signal?: AbortSignal) {
    signal?.throwIfAborted();
    const page = reference.blank ? undefined : await pdf?.getPage(reference.index + 1);
    if (!reference.blank && !page)
        throw Error('Die Seite wird noch geladen. Bitte kurz warten.');
    const scale = dpi / 72;
    const viewport = page ? pageViewport(page, reference, undefined, scale) : undefined;
    const blank = reference.blank ? blankPageSize(reference) : { width: 595.28, height: 841.89 };
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport?.width || blank.width * scale);
    canvas.height = Math.ceil(viewport?.height || blank.height * scale);
    const task = page && viewport ? page.render({ canvas, viewport }) : undefined;
    const cancel = () => task?.cancel();
    signal?.addEventListener('abort', cancel, { once: true });
    try {
        if (task)
            await task.promise;
        else {
            const ctx = canvas.getContext('2d')!;
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        await paintCanvasAnnotations(canvas.getContext('2d')!, reference.annotations||[], canvas.width, canvas.height);
        signal?.throwIfAborted();
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(Error('PNG konnte nicht erstellt werden.')), 'image/png'));
        return new Uint8Array(await blob.arrayBuffer());
    }
    finally {
        signal?.removeEventListener('abort', cancel);
        canvas.width = 0;
        canvas.height = 0;
    }
}
