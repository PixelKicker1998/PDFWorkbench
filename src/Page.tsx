import { useEffect, useRef, useState } from 'react';
import { pdfjs } from './engine';
import { pageViewport } from './viewer';
import { readPageText } from './pdf-text';
import { AnnotationLayer } from './AnnotationLayer';
import type { Annotation } from './model';
import type { EditMode } from './annotations';
import { highlightText, indexText } from './search';
import { blankPageSize } from './model';
import type { SearchHit, TextRun } from './search';
import type { PageRef } from './model';
import type { PDFDocumentProxy } from 'pdfjs-dist';
const NO_HITS: SearchHit[] = [];
export function Page({ pdf, reference, num, width, thumb = false, hits = NO_HITS, activeHit, editMode, defaults, selectedObject, onSelectObject, onAnnotations, onObjectCreated }: {
    pdf?: PDFDocumentProxy;
    reference: PageRef;
    num: number;
    width: number;
    thumb?: boolean;
    hits?: SearchHit[];
    activeHit?: string;
    editMode?: EditMode;
    defaults?: Partial<Annotation>;
    selectedObject?: string;
    onSelectObject?: (id:string)=>void;
    onAnnotations?: (annotations:Annotation[],label:string)=>void;
    onObjectCreated?:()=>void;
}) {
    const host = useRef<HTMLDivElement>(null), drawing = useRef<HTMLDivElement>(null), text = useRef<HTMLDivElement>(null);
    const layerRef = useRef<{
        layer: pdfjs.TextLayer;
        runs: TextRun[];
    } | undefined>(undefined);
    const [visible, setVisible] = useState(false), [ratio, setRatio] = useState(1.414), [rendered, setRendered] = useState(0), [error, setError] = useState('');
    const [textError, setTextError] = useState('');
    const highlights = useRef({ hits, activeHit });
    highlights.current = { hits, activeHit };
    useEffect(() => {
        const observer = new IntersectionObserver(entries => setVisible(entries[0].isIntersecting), { rootMargin: thumb ? '100px' : '350px' });
        if (host.current)
            observer.observe(host.current);
        return () => observer.disconnect();
    }, []);
    useEffect(() => {
        if (!visible || (!pdf && !reference.blank))
            return;
        let disposed = false;
        let task: ReturnType<pdfjs.PDFPageProxy['render']> | undefined;
        let layer: pdfjs.TextLayer | undefined;
        (async () => {
            const page = reference.blank ? undefined : await pdf!.getPage(reference.index + 1);
            if (disposed)
                return;
            const viewport = page ? pageViewport(page, reference, width) : undefined;
            const blank = reference.blank ? blankPageSize(reference) : { width: 595.28, height: 841.89 };
            const height = viewport?.height || width * blank.height / blank.width;
            const canvas = document.createElement('canvas');
            const dpr = Math.min(devicePixelRatio || 1, thumb ? 1.5 : 2, Math.sqrt(16000000 / (width * height)), 16384 / Math.max(width, height));
            canvas.width = Math.ceil(width * dpr);
            canvas.height = Math.ceil(height * dpr);
            canvas.style.width = `${width}px`;
            canvas.style.height = `${height}px`;
            if (page && viewport) {
                task = page.render({ canvas, viewport, transform: [dpr, 0, 0, dpr, 0, 0] });
                await task.promise;
            }
            else {
                const ctx = canvas.getContext('2d')!;
                ctx.fillStyle = 'white';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
            }
            const layerDiv = document.createElement('div');
            layerDiv.className = 'textLayer';
            let runs: TextRun[] = [];
            let textFailed = false;
            if (!thumb && page && viewport) {
                try {
                    const content = await readPageText(page);
                    if (disposed)
                        return;
                    layerDiv.style.setProperty('--scale-factor', String(viewport.scale));
                    layerDiv.style.setProperty('--total-scale-factor', String(viewport.scale * viewport.userUnit));
                    layerDiv.style.setProperty('--scale-round-x', '1px');
                    layerDiv.style.setProperty('--scale-round-y', '1px');
                    const margin = (reference.crop || 0) * 72 / 25.4 * viewport.scale;
                    layerDiv.style.left = `${-margin}px`;
                    layerDiv.style.top = `${-margin}px`;
                    layer = new pdfjs.TextLayer({ textContentSource: content, container: layerDiv, viewport });
                    await layer.render();
                    runs = indexText(content).runs;
                    highlightText(layer.textDivs, runs, highlights.current.hits, highlights.current.activeHit);
                }
                catch (error) {
                    if (disposed)
                        return;
                    console.warn('PDF-Textebene konnte nicht erstellt werden:', error);
                    layer?.cancel();
                    layer = undefined;
                    layerDiv.replaceChildren();
                    textFailed = true;
                }
            }
            if (disposed || !drawing.current)
                return;
            // Commit bitmap and matching text together; keep the previous render until ready.
            drawing.current.replaceChildren(canvas);
            text.current?.replaceChildren(layerDiv);
            layerRef.current = layer ? { layer, runs } : undefined;
            setRatio(height / width);
            setError('');
            setTextError(textFailed ? 'Die Seite wird als Bild angezeigt. Die Textauswahl ist auf dieser Seite nicht verfügbar.' : '');
            setRendered(n => n + 1);
        })().catch(error => { if (!disposed && error?.name !== 'RenderingCancelledException')
            setError(error.message || 'Die Seite konnte nicht gerendert werden.'); });
        return () => { disposed = true; task?.cancel(); layer?.cancel(); };
    }, [pdf, reference.source, reference.index, reference.rotation, reference.crop, reference.blank, width, thumb, visible]);
    useEffect(() => { const current = layerRef.current; if (current)
        highlightText(current.layer.textDivs, current.runs, hits, activeHit); }, [hits, activeHit, rendered]);
    useEffect(() => {
        if (!activeHit || !visible || thumb)
            return;
        const marks = text.current?.querySelectorAll<HTMLElement>('[data-search-hit]');
        const mark = marks && [...marks].find(m => m.dataset.searchHit === activeHit);
        mark?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
    }, [activeHit, rendered, visible, thumb]);
    return <div ref={host} className="pdf-page" style={{ width, minHeight: width * ratio }} data-page={num}>
  <div ref={drawing} className="page-bitmap"/>
  {!thumb && <div className="page-text" ref={text}/>}
  <AnnotationLayer annotations={reference.annotations||[]} width={width} height={width*ratio} mode={!thumb?editMode:undefined} defaults={defaults||{}} selected={selectedObject} onSelect={onSelectObject} onChange={!thumb?onAnnotations:undefined} onCreate={onObjectCreated}/>
  {error && <div className="page-render-error" role="alert">{error}</div>}
  {textError && <div className="page-text-warning" role="status">{textError}</div>}
 </div>;
}
