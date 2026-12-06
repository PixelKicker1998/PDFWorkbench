import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Files, FilePlus2, GripVertical, LoaderCircle, Trash2, X } from 'lucide-react';
import { Page } from './Page';
import { usePdfSources } from './viewer';
import { moveImport, prepareImportFile } from './imports';
import type { WorkDoc } from './model';

type ImportItem = { key: number; file: File; document?: WorkDoc; error?: string };
export function ImportDialog({ files, documentName, existingPages = 0, onChoose }: {
    files: File[];
    documentName?: string;
    existingPages?: number;
    onChoose: (mode: 'append' | 'new' | null, documents?: WorkDoc[], name?: string) => void;
}) {
    const dialog = useRef<HTMLDialogElement>(null), primary = useRef<HTMLButtonElement>(null);
    const initial = useRef<Promise<ImportItem[]> | null>(null);
    const [items, setItems] = useState<ImportItem[]>(files.map((file, key) => ({ key, file })));
    const [loading, setLoading] = useState(true), [previewError, setPreviewError] = useState('');
    const [name, setName] = useState(files.length > 1 ? files[0].name.replace(/\.[^.]+$/, '') + ' – Sammlung.pdf' : files[0].name.replace(/\.[^.]+$/, '') + '.pdf');
    const dragged = useRef(-1);
    const documents = useMemo(() => items.flatMap(item => item.document ? [item.document] : []), [items]);
    const pdfs = usePdfSources(documents, error => setPreviewError(error instanceof Error ? error.message : String(error)));
    useEffect(() => {
        const element = dialog.current!; element.showModal(); primary.current?.focus();
        return () => element.close();
    }, []);
    useEffect(() => {
        let cancelled = false;
        initial.current ??= Promise.all(files.map(async (file, key): Promise<ImportItem> => {
            try { return { key, file, document: await prepareImportFile(file) }; }
            catch (error) { return { key, file, error: error instanceof Error ? error.message : String(error) }; }
        }));
        initial.current.then(result => { if (!cancelled) { setItems(result); setLoading(false); } });
        return () => { cancelled = true; };
    }, [files]);
    const ready = !loading && documents.length > 0 && items.every(item => item.document);
    useEffect(() => { if (ready) primary.current?.focus(); }, [ready]);
    const choose = (mode: 'append' | 'new') => { if (ready) onChoose(mode, documents, name); };
    const total = documents.reduce((sum, d) => sum + d.pages.length, 0);
    return <dialog ref={dialog} className="modal import-dialog import-preview-dialog" aria-labelledby="import-title" aria-describedby="import-description" onCancel={e => { e.preventDefault(); onChoose(null); }}>
        <div className="modal-title"><h2 id="import-title">{files.length > 1 ? 'Dateien zusammenführen' : 'Dateien öffnen'}</h2><button className="icon-button" aria-label="Import abbrechen" onClick={() => onChoose(null)}><X size={17}/></button></div>
        <p id="import-description">{files.length > 1 ? 'Alle ausgewählten PDFs und Bilder werden zu einem Dokument verbunden. Lege vor dem Import die Reihenfolge der Dateien fest.' : documentName ? `Die Datei an „${documentName}“ anhängen oder als neues Dokument öffnen.` : 'Die Datei als neues Dokument öffnen.'}</p>
        {documentName && <p className="import-existing">Beim Anhängen stehen die {existingPages} Seiten von <strong>{documentName}</strong> vor diesen Dateien.</p>}
        <div className="import-order-heading"><strong>Reihenfolge und Vorschau</strong><span>{loading ? 'Dateien werden vorbereitet …' : `${documents.length} Dateien · ${total} Seiten`}</span></div>
        <ol className="import-file-list" aria-label="Reihenfolge der Dateien" aria-busy={loading}>
            {items.map((item, index) => {
                const ref = item.document?.pages[0], count = item.document?.pages.length || 0;
                const start = items.slice(0, index).reduce((sum, entry) => sum + (entry.document?.pages.length || 0), 0) + 1;
                return <li key={item.key} draggable={!loading} onDragStart={e => { dragged.current = index; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(item.key)); }} onDragOver={e => { if (dragged.current >= 0) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } }} onDrop={e => { e.preventDefault(); e.stopPropagation(); if (dragged.current >= 0) setItems(current => moveImport(current, dragged.current, index)); dragged.current = -1; }} onDragEnd={() => { dragged.current = -1; }}>
                    <GripVertical size={17} className="file-grip"/>
                    <div className="import-file-thumb">{ref ? <Page pdf={pdfs.get(ref.source)} reference={ref} num={1} width={window.innerWidth < 760 ? 58 : 76} thumb/> : <LoaderCircle size={20} className={loading ? 'spin' : ''}/>}</div>
                    <div className="import-file-info"><strong>{index + 1}. {item.file.name}</strong>{item.error ? <p role="alert">{item.error}</p> : <span>{count ? `${count} ${count === 1 ? 'Seite' : 'Seiten'} · Position ${start}${count > 1 ? `–${start + count - 1}` : ''}` : 'Wird vorbereitet …'}</span>}<span>Alle Seiten dieser Datei bleiben zusammen.</span></div>
                    <div className="import-file-actions"><button className="icon-button" disabled={loading || index === 0} aria-label={`${item.file.name} nach oben`} onClick={() => setItems(current => moveImport(current, index, index - 1))}><ArrowUp size={16}/></button><button className="icon-button" disabled={loading || index === items.length - 1} aria-label={`${item.file.name} nach unten`} onClick={() => setItems(current => moveImport(current, index, index + 1))}><ArrowDown size={16}/></button><button className="icon-button" disabled={loading} aria-label={`${item.file.name} aus Auswahl entfernen`} onClick={() => setItems(current => current.filter(entry => entry.key !== item.key))}><Trash2 size={15}/></button></div>
                </li>;
            })}
        </ol>
        {!items.length && <p role="status">Keine Dateien mehr ausgewählt.</p>}
        {previewError && <p className="small-note">Eine Vorschau konnte nicht geladen werden: {previewError}</p>}
        <label className="import-name">Name des neuen Dokuments<input aria-label="Name des neuen Dokuments" value={name} onChange={e => setName(e.target.value)}/></label>
        <div className="import-choices">
            {documentName ? <><button ref={primary} className="primary" disabled={!ready} onClick={() => choose('append')}><Files size={17}/> Anhängen</button><button className="secondary" disabled={!ready} onClick={() => choose('new')}><FilePlus2 size={17}/> Als neues Dokument öffnen</button></> : <button ref={primary} className="primary" disabled={!ready} onClick={() => choose('new')}><Files size={17}/> Als ein Dokument öffnen</button>}
            <button className="import-cancel" onClick={() => onChoose(null)}>Abbrechen</button>
        </div>
    </dialog>;
}
