import { zipSync } from 'fflate';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, ExternalLink, Image, LoaderCircle, RefreshCw, X, ArrowRight } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { WorkDoc } from './model';
import type { EmbeddedImage } from './images';
import { extractImages } from './images';
import { download } from './engine';
export function ImageGallery({ doc, pdfs, onClose, onReplace, onPage }: {
    doc: WorkDoc;
    pdfs: Map<string, PDFDocumentProxy>;
    onClose: () => void;
    onReplace: (image: EmbeddedImage, file: File, mode: 'contain' | 'cover' | 'stretch') => Promise<void>;
    onPage: (page: number) => void;
}) {
    const [images, setImages] = useState<EmbeddedImage[]>([]), [progress, setProgress] = useState(''), [error, setError] = useState(''), [loading, setLoading] = useState(true), [selected, setSelected] = useState(''), [external, setExternal] = useState<Window | null>(null), [saving, setSaving] = useState(false);
    const [replacementMode, setReplacementMode] = useState<'contain' | 'cover' | 'stretch'>('contain');
    const replace = useRef<HTMLInputElement>(null), urls = useRef(new Set<string>());
    useEffect(() => {
        const controller = new AbortController();
        const allocated = new Set<string>();
        setImages([]);
        setLoading(true);
        setError('');
        setSelected('');
        extractImages(doc, pdfs, controller.signal, setProgress, image => { allocated.add(image.url); urls.current.add(image.url); setImages(list => { const index = list.findIndex(i => i.id === image.id); return index < 0 ? [...list, image] : list.map(i => i.id === image.id ? image : i); }); setSelected(id => id || image.id); }).then(result => { if (controller.signal.aborted)
            return; setProgress(`${result.count} Bildobjekte gefunden`); if (result.failures)
            setError(`${result.failures} Bildvorkommen konnten nicht dekodiert werden.`); }).catch(e => { if (!controller.signal.aborted)
            setError(e.message); }).finally(() => { if (!controller.signal.aborted)
            setLoading(false); });
        return () => { controller.abort(); for (const url of allocated) {
            URL.revokeObjectURL(url);
            urls.current.delete(url);
        } };
    }, [doc.id, doc.pages, pdfs]);
    useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === 'Escape')
        onClose(); }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key); }, [onClose]);
    useEffect(() => { if (!external)
        return; const tick = setInterval(() => { if (external.closed)
        setExternal(null); }, 500); return () => clearInterval(tick); }, [external]);
    useEffect(() => () => { external?.close(); }, [external]);
    const active = images.find(i => i.id === selected) || images[0];
    const name = (image: EmbeddedImage, extension = 'png') => `${doc.name.replace(/\.pdf$/i, '')}-Seite-${image.pages[0]}-Bild-${images.findIndex(i => i.id === image.id) + 1}.${extension}`;
    const save = async (image: EmbeddedImage, original = false) => { setSaving(true); try {
        await download(original && image.jpeg ? image.jpeg : new Uint8Array(await image.png.arrayBuffer()), name(image, original ? 'jpg' : 'png'), original ? 'image/jpeg' : 'image/png');
    }
    catch (e) {
        setError((e as Error).message);
    }
    finally {
        setSaving(false);
    } };
    const saveAll = async () => { setSaving(true); try {
        const entries: Record<string, Uint8Array> = {};
        for (const image of images)
            entries[name(image)] = new Uint8Array(await image.png.arrayBuffer());
        await download(zipSync(entries), doc.name.replace(/\.pdf$/i, '') + '-eingebettete-Bilder.zip', 'application/zip');
    }
    catch (e) {
        setError((e as Error).message);
    }
    finally {
        setSaving(false);
    } };
    const popout = () => { const win = window.open('', 'pdf-workbench-images', `width=1060,height=760`); if (!win) {
        setError('Das separate Fenster wurde vom Browser blockiert. Erlaube Pop-ups für diese App.');
        return;
    } win.document.title = `Bilder – ${doc.name}`; win.document.documentElement.dataset.theme = document.documentElement.dataset.theme; win.document.body.replaceChildren(); for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')) {
        const style = win.document.createElement('link');
        style.rel = 'stylesheet';
        style.href = link.href;
        win.document.head.append(style);
    } for (const style of document.querySelectorAll('style'))
        win.document.head.append(style.cloneNode(true)); setExternal(win); };
    const content = <section className={`image-gallery ${external ? 'gallery-popout' : ''}`} role="dialog" aria-modal={!external} aria-label="Eingebettete Bilder"><header className="gallery-header"><div><Image size={20}/><div><h2>Eingebettete Bilder</h2><p>{doc.name} · {images.length} Bildobjekte</p></div></div><div>{!external && <button className="secondary" onClick={popout}><ExternalLink size={15}/>Eigenes Fenster</button>}<button className="icon-button" aria-label="Bildgalerie schließen" onClick={onClose}><X size={20}/></button></div></header>
 <div className="gallery-actions"><span role="status">{loading && <LoaderCircle size={15} className="spin"/>}{progress}</span><button className="primary" disabled={!images.length || loading || saving} onClick={() => void saveAll()}><Download size={15}/>Alle Bilder als ZIP</button></div>
 {error && <p className="gallery-error" role="alert">{error}</p>}
 <div className="gallery-body"><div className="gallery-grid">{images.map((image, index) => <button key={image.id} className={`image-tile ${active?.id === image.id ? 'selected' : ''}`} onClick={() => setSelected(image.id)}><div className="image-checker"><img src={image.url} alt={`Eingebettetes Bild ${index + 1}`} loading="lazy"/></div><span>Bild {index + 1}<small>{image.width} × {image.height} px</small></span><small>Seite {image.pages.join(', ')} · {image.uses} Verwendungen</small></button>)}{!images.length && !loading && <div className="gallery-empty"><Image size={32}/><h3>Keine Rasterbilder gefunden</h3><p>Texte und Vektorgrafiken sind keine eingebetteten Rasterbilder.</p></div>}</div>
 {active && <aside className="image-details"><div className="image-checker image-detail-preview"><img src={active.url} alt="Ausgewähltes Bild"/></div><h3>Bild {images.findIndex(i => i.id === active.id) + 1}</h3><dl><dt>Pixel</dt><dd>{active.width} × {active.height}</dd><dt>Farbraum</dt><dd>{active.color.replace(/\//g, '')}</dd><dt>Transparenz</dt><dd>{active.transparency ? 'Ja' : 'Nein / nicht angegeben'}</dd><dt>PNG-Größe</dt><dd>{(active.png.size / 1024).toFixed(1)} KB</dd><dt>Verwendungen</dt><dd>{active.uses}</dd></dl><button className="secondary full" onClick={() => { onPage(active.pages[0]); if (external)
        window.focus();
    else
        onClose(); }}><ArrowRight size={14}/>Zur Seite {active.pages[0]}</button><button className="primary full" disabled={saving} onClick={() => void save(active)}><Download size={15}/>Bild als PNG herunterladen</button>{active.jpeg && <button className="secondary full" disabled={saving} onClick={() => void save(active, true)}>Original-JPEG herunterladen</button>}<div className="image-replace"><h3>Bild ersetzen</h3><p>Position, Größe und Drehung bleiben erhalten. Alle {active.uses} Verwendungen dieses Bildobjekts in dieser PDF-Quelle werden ersetzt. Die Anpassung an den vorhandenen Bildrahmen legst du hier fest.</p><label className="replacement-mode">Anpassung<select value={replacementMode} onChange={e => setReplacementMode(e.target.value as typeof replacementMode)}><option value="contain">Einpassen – Proportionen erhalten</option><option value="cover">Ausfüllen – Rand beschneiden</option><option value="stretch">Strecken – ganzen Rahmen füllen</option></select></label><button className="secondary full" disabled={!active.reference || saving || loading} onClick={() => replace.current?.click()}><RefreshCw size={15}/>Ersatzbild auswählen …</button>{!active.reference && <p>Inline-Bilder können exportiert, aber derzeit nicht ersetzt werden.</p>}</div></aside>}
 </div><input hidden ref={replace} type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file || !active)
        return; setSaving(true); try {
        await onReplace(active, file, replacementMode);
    }
    catch (error) {
        setError((error as Error).message);
    }
    finally {
        setSaving(false);
    } }}/></section>;
    return external ? createPortal(content, external.document.body) : <div className="modal-backdrop gallery-backdrop">{content}</div>;
}
