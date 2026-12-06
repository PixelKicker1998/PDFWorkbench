import { useEffect, useMemo, useRef, useState } from 'react';
import { LoaderCircle, X } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { exportLayout } from './engine';
import { LayoutControls } from './ToolPanel';
import { notesPlan } from './layout';
import type { LayoutOptions } from './layout';
import type { WorkDoc } from './model';
import { uid } from './model';
import { usePdfSources } from './viewer';
import { Page } from './Page';
import { annotationLines } from './annotations';
import { useWheelZoom } from './wheel-zoom';

export function LayoutDialog({ document: source, options, onOptions, comments, onComment, onClose, onApply, applying }: {
    document: WorkDoc; options: LayoutOptions; onOptions: (value: LayoutOptions) => void;
    comments: Record<string, string>; onComment: (pageId: string, text: string) => void;
    onClose: () => void; onApply: () => void; applying: boolean;
}) {
    const dialog = useRef<HTMLDialogElement>(null), previewContainer = useRef<HTMLDivElement>(null);
    const [preview, setPreview] = useState<WorkDoc | null>(null);
    const [renderedOptions, setRenderedOptions] = useState(options);
    const [generating, setGenerating] = useState(true), [error, setError] = useState('');
    const [previewWidth, setPreviewWidth] = useState(window.innerWidth < 760 ? 220 : 320);
    useWheelZoom(previewContainer, previewWidth, setPreviewWidth, 120, 1200, !!preview);
    useEffect(() => {
        const element = dialog.current!; element.showModal();
        return () => element.close();
    }, []);
    useEffect(() => {
        const controller = new AbortController(); let disposed = false;
        setGenerating(true); setError('');
        const timer = setTimeout(async () => {
            try {
                const bytes = await exportLayout(source.sources, source.pages, options, controller.signal);
                controller.signal.throwIfAborted();
                const parsed = await PDFDocument.load(bytes), sourceId = uid();
                if (disposed) return;
                setRenderedOptions(options);
                setPreview({ id: uid(), name: 'Layoutvorschau.pdf', sources: [{ id: sourceId, bytes }], pages: parsed.getPages().map((_, index) => ({ id: uid(), source: sourceId, index, rotation: 0 })), past: [], future: [], revision: 0, savedRevision: 0, size: bytes.length });
            } catch (error) {
                if (!disposed && !controller.signal.aborted) setError(error instanceof Error ? error.message : String(error));
            } finally { if (!disposed) setGenerating(false); }
        }, 200);
        return () => { disposed = true; clearTimeout(timer); controller.abort(); };
    }, [source, options]);
    const documents = useMemo(() => preview ? [preview] : [], [preview]);
    const pdfs = usePdfSources(documents, error => setError(error instanceof Error ? error.message : String(error)));
    const notePlan = options.mode === 'notes' ? notesPlan(source.pages.length, options, source.pages.map(page => comments[page.id] || '')) : null;
    const notes = renderedOptions.mode === 'notes' ? notesPlan(source.pages.length, renderedOptions, source.pages.map(page => comments[page.id] || '')).sheets : [];
    const overflowing = new Set(notePlan?.sheets.flat().filter(item => item.note.text && annotationLines(item.note, notePlan.width, notePlan.height).overflow).map(item => item.source) || []);
    return <dialog ref={dialog} className="modal layout-dialog" aria-labelledby="layout-dialog-title" onCancel={e => { e.preventDefault(); onClose(); }}>
        <div className="modal-title"><div><h2 id="layout-dialog-title">Layout transformieren</h2><p>{source.name} · {source.pages.length} Seiten</p></div><button className="icon-button" aria-label="Layoutvorschau schließen" onClick={onClose}><X size={18}/></button></div>
        <div className="layout-dialog-body">
            <section className="layout-dialog-controls tool-content" aria-label="Layoutoptionen">
                <LayoutControls value={options} onChange={onOptions} count={source.pages.length}/>
                {options.mode === 'notes' && <section className="slide-comments"><h3>Kommentare pro Folie</h3><p className="small-note">Jede Folie hat ein eigenes Feld. Die Kommentare erscheinen rechts neben der jeweiligen Folie.</p>{source.pages.map((page, index) => <label key={page.id}>Folie {index + 1}<textarea aria-label={`Kommentar zu Folie ${index + 1}`} rows={3} value={comments[page.id] || ''} onChange={e => onComment(page.id, e.target.value)} placeholder="Kommentar schreiben …"/>{overflowing.has(index)&&<span className="comment-overflow" role="status">Der Kommentar ist zu lang für diese Aufteilung. Bitte weniger Folien pro Seite wählen oder den Text kürzen.</span>}</label>)}</section>}
            </section>
            <section className="layout-live-preview" aria-label="Live-Vorschau der Ausgabeseiten">
                <div className="layout-preview-toolbar"><strong>Vorschau {preview ? `· ${preview.pages.length} Seiten` : ''}</strong><label>Größe<select aria-label="Vorschaugröße" value={previewWidth} onChange={e => setPreviewWidth(Number(e.target.value))}><option value={220}>Klein</option><option value={320}>Mittel</option><option value={440}>Groß</option>{![220,320,440].includes(previewWidth)&&<option value={previewWidth}>{Math.round(previewWidth)} px</option>}</select></label></div>
                <div className="layout-generation-status" role="status">{generating ? <><LoaderCircle size={14} className="spin"/> Vorschau wird aktualisiert …</> : error ? 'Vorschau nicht verfügbar' : 'Vorschau aktuell'}<span className="wheel-zoom-hint"> · Strg/⌘ + Mausrad zum Zoomen</span></div>
                {error && <p className="layout-preview-error" role="alert">{error}</p>}
                <div ref={previewContainer} className="layout-preview-pages" aria-busy={generating}>
                    {preview?.pages.map((page, index) => <figure key={page.id}><figcaption>Ausgabeseite {index + 1}{renderedOptions.mode === 'notes' && notes[index] ? ` · Folien ${notes[index].map(item => item.source + 1).join(', ')}` : ''}</figcaption><Page pdf={pdfs.get(page.source)} reference={{ ...page, annotations: notes[index]?.map(item => item.note) }} num={index + 1} width={previewWidth} thumb/></figure>)}
                    {!preview && !error && <p className="small-note">Die Ausgabeseiten werden vorbereitet.</p>}
                </div>
            </section>
        </div>
        <div className="layout-dialog-footer"><button className="secondary" onClick={onClose}>Abbrechen</button><button className="primary" disabled={generating || !!error || !preview || applying || overflowing.size > 0} onClick={onApply}>{applying ? <><LoaderCircle size={16} className="spin"/> Layout wird erstellt …</> : 'Layout als neues Dokument erstellen'}</button></div>
    </dialog>;
}
