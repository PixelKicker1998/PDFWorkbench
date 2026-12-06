import { zipSync } from 'fflate';
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FileText, FolderOpen, Plus, Download, Undo2, Redo2, MousePointer2, Hand, Minus, Maximize, PanelLeftClose, PanelRightClose, Layers, Bookmark, Info, Settings, ShieldCheck, ChevronDown, ChevronLeft, ChevronRight, RotateCw, RotateCcw, Copy, Trash2, ArrowUpDown, Scissors, Crop, Files, Image, Search, X, Check, ArrowRight, GripVertical, LayoutGrid, List, Sun, Moon, Monitor, Clock, FilePlus2, CheckCheck, Menu, LoaderCircle, SlidersHorizontal } from 'lucide-react';
import { PDFDocument, PDFName, PDFNumber } from 'pdf-lib';
import { Page } from './Page';
import { ToolPanel } from './ToolPanel';
import type { Tool } from './ToolPanel';
import type { Annotation } from './model';
import type { EditMode } from './annotations';
import { defaultLayout, notesPlan } from './layout';
import type { LayoutOptions } from './layout';
import { usePdfSources, renderPagePng } from './viewer';
import { indexText, findTextMatches } from './search';
import { readPageText } from './pdf-text';
import type { SearchHit } from './search';
import { ImageGallery } from './ImageGallery';
import { PageExportDialog } from './PageExportDialog';
import { ImportDialog } from './ImportDialog';
import { LayoutDialog } from './LayoutDialog';
import { combineImports, prepareImportFile } from './imports';
import type { EmbeddedImage } from './images';
import { exportPdf, exportLayout, download, replacePdfImage } from './engine';
import { createDemo } from './pdf';
import { edit, undo, redo, uid, selectRange, movePages, appendDocument, referenceSize, rotateReference, cropReference } from './model';
import type { WorkDoc, PageRef } from './model';
import 'pdfjs-dist/web/pdf_viewer.css';
import './style.css';
import { useWheelZoom } from './wheel-zoom';
import { startPwaUpdates, rememberPwaUpdate, requestPwaUpdateCheck } from './pwa';
type Panel = 'pages' | 'tools' | 'info' | 'history';
const IconButton = ({ icon: Icon, label, action, disabled = false, selected = false }: {
    icon: typeof Plus;
    label: string;
    action: () => void;
    disabled?: boolean;
    selected?: boolean;
}) => <button type="button" className={`icon-button ${selected ? 'selected' : ''}`} title={label} aria-label={label} onClick={action} disabled={disabled}><Icon size={17}/></button>;
function App() {
    const [docs, setDocs] = useState<WorkDoc[]>([]), [active, setActive] = useState(''), [selection, setSelection] = useState<number[]>([0]), [page, setPage] = useState(1), [zoom, setZoom] = useState(() => window.innerWidth < 650 ? Math.min(.85, (window.innerWidth - 38) / 595) : .85), [grid, setGrid] = useState(false), [left, setLeft] = useState(window.innerWidth > 760), [right, setRight] = useState(window.innerWidth > 760), [panel, setPanel] = useState<Panel>('pages'), [busy, setBusy] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState(''), [menu, setMenu] = useState(''), [settings, setSettings] = useState(false), [theme, setTheme] = useState(localStorage.getItem('theme') || 'system'), [range, setRange] = useState(''), [crop, setCrop] = useState(5), [search, setSearch] = useState(''), [searchOpen, setSearchOpen] = useState(false), [hits, setHits] = useState<SearchHit[]>([]), [hand, setHand] = useState(false), [offline, setOffline] = useState(!navigator.onLine);
    const [activeHit, setActiveHit] = useState(0), [searching, setSearching] = useState(false), [gallery, setGallery] = useState(false), [pageExport, setPageExport] = useState(false), [dropTarget, setDropTarget] = useState<number | null>(null);
    const [pendingImport, setPendingImport] = useState<{ files: File[]; targetId?: string; targetName?: string; existingPages: number } | null>(null);
    const [tool,setTool]=useState<Tool>('organize'),[editMode,setEditMode]=useState<EditMode>('select'),[objectSelection,setObjectSelection]=useState<{pageId:string;id:string}|null>(null),[objectDefaults,setObjectDefaults]=useState<Partial<Annotation>>({text:'Dein Text',fontSize:18,color:'#173f34',opacity:1,strokeWidth:2}),[layout,setLayout]=useState<LayoutOptions>(defaultLayout),[mobileMenu,setMobileMenu]=useState(false);
    const [layoutOpen,setLayoutOpen]=useState(false),[layoutComments,setLayoutComments]=useState<Record<string,string>>({});
    const [offlineReady,setOfflineReady]=useState(false),[installedUpdate,setInstalledUpdate]=useState('');
    const saveLatest=useRef<(selected?:boolean)=>Promise<void>>(async()=>{});
    const importRunning = useRef(false);
    const searchGeneration = useRef(0), textCache = useRef(new Map<string, Promise<string>>());
    const input = useRef<HTMLInputElement>(null), stage = useRef<HTMLDivElement>(null), drag = useRef(-1), abort = useRef<AbortController | null>(null);
    useEffect(() => {
        const media = window.matchMedia('(max-width: 760px)');
        const resize = () => { if (media.matches) {
            setLeft(false);
            setRight(false);
        } };
        media.addEventListener('change', resize);
        return () => media.removeEventListener('change', resize);
    }, []);
    const doc = docs.find(d => d.id === active);
    useWheelZoom(stage, zoom, setZoom, .05, 2, !!doc && !grid);
    const update = (fn: (d: WorkDoc) => WorkDoc) => setDocs(ds => ds.map(d => d.id === active ? fn(d) : d));
    const change = (pages: PageRef[], label: string) => update(d => edit(d, pages, label));
    const activateMode=(mode:EditMode)=>{setEditMode(mode);setObjectSelection(null);if(mode!=='select')setObjectDefaults(v=>({...v,angle:0,opacity:mode==='highlight'?.3:1,fontSize:18,text:mode==='stamp'?'GEPRÜFT':mode==='text'?'Dein Text':v.text}));};
    const openTool=(next:Tool,mode?:EditMode)=>{setTool(next);setRight(true);setHand(false);setGrid(false);setMobileMenu(false);setPanel('tools');if(next==='layout')setLayoutOpen(true);if(mode)activateMode(mode);if(next==='watermark'){setObjectSelection(null);setObjectDefaults(v=>({...v,text:'VERTRAULICH',fontSize:42,opacity:.2,angle:-35}));}};
    const selectedObject=doc?.pages.find(p=>p.id===objectSelection?.pageId)?.annotations?.find(a=>a.id===objectSelection?.id);
    const annotationsChange=(pageId:string,annotations:Annotation[],label:string)=>update(d=>edit(d,d.pages.map(p=>p.id===pageId?{...p,annotations}:p),label));
    const changeObject=(patch:Partial<Annotation>)=>{if(!objectSelection)return;update(d=>edit(d,d.pages.map(p=>p.id===objectSelection.pageId?{...p,annotations:p.annotations?.map(a=>a.id===objectSelection.id?{...a,...patch}:a)}:p),'Objekt bearbeitet'));};
    const chooseObject=(pageId:string,id:string)=>{if(id)setEditMode('select');setObjectSelection(id?{pageId,id}:null);const index=doc?.pages.findIndex(p=>p.id===pageId)??-1;if(index>=0){setPage(index+1);setSelection([index]);}};
    const deleteObject=()=>{if(!objectSelection)return;const ref=doc?.pages.find(p=>p.id===objectSelection.pageId);if(ref)annotationsChange(ref.id,(ref.annotations||[]).filter(a=>a.id!==objectSelection.id),'Objekt gelöscht');setObjectSelection(null);};
    const duplicateObject=()=>{if(!objectSelection||!selectedObject)return;const ref=doc!.pages.find(p=>p.id===objectSelection.pageId)!;const copy={...selectedObject,id:uid(),x:Math.min(1-selectedObject.width,selectedObject.x+.02),y:Math.min(1-selectedObject.height,selectedObject.y+.02)};annotationsChange(ref.id,[...(ref.annotations||[]),copy],'Objekt dupliziert');chooseObject(ref.id,copy.id);};
    const reorderObject=(front:boolean)=>{if(!objectSelection||!selectedObject)return;const ref=doc!.pages.find(p=>p.id===objectSelection.pageId)!;const remaining=(ref.annotations||[]).filter(a=>a.id!==selectedObject.id);annotationsChange(ref.id,front?[...remaining,selectedObject]:[selectedObject,...remaining],'Objekte angeordnet');};
    const insertImage=async(file:File)=>{try{const bitmap=await createImageBitmap(file),canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;canvas.getContext('2d')!.drawImage(bitmap,0,0);bitmap.close();const image=canvas.toDataURL('image/png');if(selectedObject?.kind==='image')changeObject({image});else {const dimensions=doc?.pages[page-1]?referenceSize(doc.pages[page-1]):{width:595.28,height:841.89};setObjectDefaults(v=>({...v,image,width:.3,height:Math.min(.6,.3*canvas.height/canvas.width*dimensions.width/dimensions.height)}));setEditMode('image');setObjectSelection(null);setNotice('Klicke auf die Seite, um das Bild einzufügen.');}}catch(e){report(e);}};
    const applyWatermark=(scope:string)=>{if(!doc)return;const targets=new Set(scope==='all'?doc.pages.map((_,i)=>i):scope==='current'?[page-1]:selection);change(doc.pages.map((p,i)=>targets.has(i)?{...p,annotations:[...(p.annotations||[]),{color:'#173f34',opacity:.2,strokeWidth:1,fontSize:42,...objectDefaults,id:uid(),x:.1,y:.38,width:.8,height:.24,kind:'watermark'} as Annotation]}:p),'Wasserzeichen eingefügt');};
    const report = (e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError')
            return;
        setError(e instanceof Error ? e.message : String(e));
    };
    useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('theme', theme); }, [theme]);
    useEffect(()=>{
        if(!import.meta.env.PROD)return;
        return startPwaUpdates(event=>{
            if(event.type==='ready')setOfflineReady(true);
            if(event.type==='updated')setNotice('Neue Version wurde installiert.');
            if(event.type==='update'){setInstalledUpdate(event.version);setNotice('Neue Version installiert. Sie wird übernommen, sobald alle Dokumente geschlossen sind.');}
            if(event.type==='error')setNotice('Die Offline-Installation konnte noch nicht abgeschlossen werden. Bitte bei Internetverbindung erneut öffnen.');
        });
    },[]);
    useEffect(()=>{
        if(!installedUpdate||docs.length||busy||pendingImport||layoutOpen||gallery||pageExport||settings||error)return;
        rememberPwaUpdate(installedUpdate);
        window.location.reload();
    },[installedUpdate,docs.length,busy,pendingImport,layoutOpen,gallery,pageExport,settings,error]);

    useEffect(() => {
        const fn = (e: BeforeUnloadEvent) => {
            if (docs.some(d => d.revision !== d.savedRevision)) {
                e.preventDefault();
            }
        };
        window.addEventListener('beforeunload', fn);
        return () => window.removeEventListener('beforeunload', fn);
    }, [docs]);
    useEffect(() => { const on = () => setOffline(!navigator.onLine); window.addEventListener('online', on); window.addEventListener('offline', on); return () => { window.removeEventListener('online', on); window.removeEventListener('offline', on); }; }, []);
    const pdfs = usePdfSources(docs, report);
    const pdf = !!doc && doc.pages.every(p => p.blank || pdfs.has(p.source));
    useEffect(() => { if(doc){const width=referenceSize(doc.pages[0]).width;setZoom(Math.max(.05,Math.min(.85,((stage.current?.clientWidth||window.innerWidth)-64)/width)));} setSelection([0]); setPage(1); setSearch(''); setHits([]); setActiveHit(0); setGallery(false); setPageExport(false); setObjectSelection(null); searchGeneration.current++; }, [active]);
    const addBytes = async (bytes: Uint8Array, name: string, appendTo?: string, overlays?: Annotation[][], dirty = false) => {
        const parsed = await PDFDocument.load(bytes);
        const source = uid();
        const d: WorkDoc = { id: uid(), name, sources: [{ id: source, bytes }], pages: parsed.getPages().map((sourcePage, index) => {const box=sourcePage.getCropBox(),unit=sourcePage.node.lookupMaybe(PDFName.of('UserUnit'),PDFNumber)?.asNumber()||1;return {id:uid(),source,index,rotation:0,annotations:overlays?.[index],displaySize:{width:(sourcePage.getRotation().angle%180?box.height:box.width)*unit,height:(sourcePage.getRotation().angle%180?box.width:box.height)*unit}};}), past: [], future: [], revision: dirty ? 1 : 0, savedRevision: 0, size: bytes.length };
        if (!d.pages.length)
            throw Error('Das Dokument enthält keine Seiten.');
        if (appendTo) {
            setDocs(ds => ds.map(target => target.id === appendTo ? appendDocument(target, d) : target));
        }
        else {
            setDocs(ds => [...ds, d]);
            setActive(d.id);
        }
        return d;
    };
    const importPrepared = (documents:WorkDoc[],appendTo?:string,name?:string) => {
        const combined=combineImports(documents,name);
        if(appendTo)setDocs(current=>current.map(target=>target.id===appendTo?appendDocument(target,combined):target));
        else {setDocs(current=>[...current,combined]);setActive(combined.id);}
    };
    const performImport = async (files: File[]) => {
        if(importRunning.current)return;
        importRunning.current=true;setBusy('Dateien werden geöffnet …');
        try {const documents=await Promise.all(files.map(prepareImportFile));importPrepared(documents);}
        catch(e){report(e);}
        finally {importRunning.current=false;setBusy('');if(input.current)input.current.value='';}
    };
    const importFiles = (files: FileList | File[]) => {
        if (busy || pendingImport || layoutOpen || importRunning.current)
            return;
        const selected = Array.from(files);
        if (input.current)
            input.current.value = '';
        if (!selected.length)
            return;
        setMenu('');
        if (doc || selected.length > 1)
            setPendingImport({ files: selected, targetId: doc?.id, targetName: doc?.name, existingPages: doc?.pages.length || 0 });
        else
            void performImport(selected);
    };
    useEffect(() => {
        if (!menu)
            return;
        const dismiss = (event: PointerEvent) => {
            if (event.target instanceof Element && !event.target.closest('.menu-wrap'))
                setMenu('');
        };
        document.addEventListener('pointerdown', dismiss);
        return () => document.removeEventListener('pointerdown', dismiss);
    }, [menu]);
    const transformDocument=async()=>{if(!doc)return;const original=doc;setBusy('Layout wird erstellt …');const controller=new AbortController();abort.current=controller;try{const bytes=await exportLayout(original.sources,original.pages,layout,controller.signal);controller.signal.throwIfAborted();const overlays=layout.mode==='notes'?notesPlan(original.pages.length,layout,original.pages.map(page=>layoutComments[page.id]||'')).sheets.map(sheet=>sheet.map(item=>({...item.note,id:uid()}))):undefined;await addBytes(bytes,original.name.replace(/\.pdf$/i,'')+(layout.mode==='notes'?' – Notizen.pdf':' – Broschüre.pdf'),undefined,overlays,true);setLayoutOpen(false);setTool(layout.mode==='notes'?'editor':'layout');setEditMode('select');setNotice(layout.mode==='notes'?'Notizlayout erstellt. Klicke rechts neben die Folien, um Notizen zu schreiben.':'Broschürenlayout im neuen Tab erstellt.');}catch(e){setLayoutOpen(false);report(e);}finally{setBusy('');abort.current=null;}};
    const demo = async () => {
        setBusy('Beispieldokument erstellen …');
        try {
            await addBytes(await createDemo(), 'Gestaltungsnotizen.pdf');
        }
        catch (e) {
            report(e);
        }
        finally {
            setBusy('');
        }
    };
    const blank = async () => { const d = await PDFDocument.create(); d.addPage(); await addBytes(await d.save(), 'Unbenannt.pdf'); setMenu(''); };
    const mutate = (action: string) => {
        if (!doc)
            return;
        const selected = new Set(selection);
        let pages = [...doc.pages];
        if (action === 'delete') {
            if (selection.length === pages.length) {
                setError('Mindestens eine Seite muss im Dokument bleiben.');
                return;
            }
            pages = pages.filter((_, i) => !selected.has(i));
        }
        if (action === 'duplicate')
            pages = pages.flatMap((p, i) => selected.has(i) ? [p, { ...p, id: uid() }] : [p]);
        if (action === 'rotate' || action === 'left')
            pages = pages.map((p, i) => selected.has(i) ? rotateReference(p,action==='left'?270:90) : p);
        if (action === 'reverse')
            pages.reverse();
        if (action === 'blank')
            pages.splice(Math.min(page, pages.length), 0, { id: uid(), source: '', index: 0, rotation: 0, blank: true });
        if (action === 'crop') {try {pages=pages.map((p,i)=>selected.has(i)?cropReference(p,crop):p);} catch(e){report(e);return;}}
        change(pages, ({ delete: 'Seiten gelöscht', duplicate: 'Seiten dupliziert', rotate: 'Seiten gedreht', left: 'Seiten gedreht', reverse: 'Reihenfolge umgekehrt', blank: 'Leerseite eingefügt', crop: 'Seiten zugeschnitten' })[action] || action);
        setSelection(selection.filter(i => i < pages.length).length ? selection.filter(i => i < pages.length) : [pages.length - 1]);
    };
    const save = async (selected = false) => {
        if (selected && !selection.length) {
            setError('Wähle mindestens eine Seite zum Exportieren aus.');
            return;
        }
        if (!doc)
            return;
        setBusy('PDF wird exportiert …');
        abort.current = new AbortController();
        try {
            const bytes = await exportPdf(doc.sources, selected ? doc.pages.filter((_, i) => selection.includes(i)) : doc.pages, abort.current.signal);
            await PDFDocument.load(bytes);
            const saved = await download(bytes, doc.name.replace(/\.pdf$/i, '') + (selected ? ' – Auswahl' : ' – bearbeitet') + '.pdf');
            if (!saved)
                return;
            if (!selected)
                update(d => ({ ...d, savedRevision: d.revision }));
            setNotice('PDF wurde für den Export geprüft.');
        }
        catch (e) {
            report(e);
        }
        finally {
            setBusy('');
            abort.current = null;
        }
    };
    saveLatest.current=save;
    const go = (n: number) => { const target = Math.max(1, Math.min(doc?.pages.length || 1, Number.isFinite(n) && n > 0 ? Math.trunc(n) : 1)); setPage(target); setSelection([target - 1]); stage.current?.querySelector(`[data-page="${target}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    const close = (id: string) => {
        const d = docs.find(d => d.id === id);
        if (d && d.revision !== d.savedRevision && !confirm('Ungespeicherte Änderungen verwerfen und Dokument schließen?'))
            return;
        setDocs(ds => ds.filter(d => d.id !== id));
        if (id === active)
            setActive(docs.find(d => d.id !== id)?.id || '');
    };
    const merge = () => {
        if (!doc || docs.length < 2)
            return;
        change(docs.flatMap(d => d.pages.map(p => ({ ...p, id: uid() }))), 'Dokumente zusammengeführt');
        update(d => ({ ...d, sources: docs.flatMap(d => d.sources) }));
        setNotice('Alle geöffneten Dokumente wurden im aktiven Tab zusammengeführt.');
    };
    const goHit = (index: number, results = hits) => {
        if (!doc || !results.length)
            return;
        const next = (index + results.length) % results.length;
        setActiveHit(next);
        setGrid(false);
        const pageIndex = doc.pages.findIndex(p => p.id === results[next].pageId);
        if (pageIndex >= 0)
            go(pageIndex + 1);
    };
    const find = async () => {
        const generation = ++searchGeneration.current;
        if (!doc || !search.trim()) {
            setHits([]);
            setActiveHit(0);
            setSearching(false);
            return;
        }
        setSearching(true);
        try {
            const found: SearchHit[] = [];
            for (const ref of doc.pages) {
                if (generation !== searchGeneration.current)
                    return;
                if (ref.blank)
                    continue;
                const source = pdfs.get(ref.source);
                if (!source)
                    continue;
                const key = `${ref.source}:${ref.index}`;
                let content = textCache.current.get(key);
                if (!content) {
                    content = source.getPage(ref.index + 1).then(readPageText).then(c => indexText(c).text);
                    textCache.current.set(key, content);
                }
                found.push(...findTextMatches(await content, search, ref.id));
            }
            if (generation !== searchGeneration.current)
                return;
            setHits(found);
            setActiveHit(0);
            if (found.length)
                goHit(0, found);
        }
        catch (error) {
            if (generation === searchGeneration.current)
                report(error);
        }
        finally {
            if (generation === searchGeneration.current)
                setSearching(false);
        }
    };
    useEffect(() => {
        if (!searchOpen) {
            searchGeneration.current++;
            setHits([]);
            return;
        }
        const timer = setTimeout(() => void find(), 250);
        return () => { clearTimeout(timer); searchGeneration.current++; };
    }, [search, searchOpen, doc?.pages, pdfs]);
    useEffect(() => { const retained = new Set(docs.flatMap(d => d.sources.map(s => s.id))); for (const key of textCache.current.keys())
        if (!retained.has(key.split(':')[0]))
            textCache.current.delete(key); }, [docs]);
    const exportImages = async (indices: number[], dpi: number) => {
        if (!doc)
            return;
        setPageExport(false);
        setBusy('Seitenbilder werden gerendert …');
        const controller = new AbortController();
        abort.current = controller;
        try {
            const entries: Record<string, Uint8Array> = {};
            for (let i = 0; i < indices.length; i++) {
                controller.signal.throwIfAborted();
                const index = indices[i], ref = doc.pages[index];
                setBusy(`Seite ${i + 1} von ${indices.length} wird als PNG gerendert …`);
                entries[`${doc.name.replace(/\.pdf$/i, '')}-Seite-${index + 1}.png`] = await renderPagePng(pdfs.get(ref.source), ref, dpi, controller.signal);
            }
            controller.signal.throwIfAborted();
            if (indices.length === 1) {
                const [name, bytes] = Object.entries(entries)[0];
                await download(bytes, name, 'image/png');
            }
            else {
                await download(zipSync(entries), doc.name.replace(/\.pdf$/i, '') + '-Seiten-PNG.zip', 'application/zip');
            }
        }
        catch (e) {
            if (!controller.signal.aborted)
                report(e);
        }
        finally {
            setBusy('');
            abort.current = null;
        }
    };
    const replaceImage = async (image: EmbeddedImage, file: File, mode: 'contain' | 'cover' | 'stretch') => {
        if (!doc || !image.reference)
            return;
        const documentId = doc.id, source = doc.sources.find(s => s.id === image.source);
        if (!source)
            throw Error('Die Bildquelle wurde geschlossen.');
        let bytes = new Uint8Array(await file.arrayBuffer()), mime = file.type;
        if (mode !== 'stretch' || (mime !== 'image/png' && mime !== 'image/jpeg')) {
            const bitmap = await createImageBitmap(file);
            const canvas = document.createElement('canvas');
            canvas.width = bitmap.width;
            canvas.height = mode === 'stretch' ? bitmap.height : Math.max(1, Math.round(bitmap.width * image.height / image.width));
            if (canvas.width * canvas.height > 32000000) {
                const limit = Math.sqrt(32000000 / (canvas.width * canvas.height));
                canvas.width = Math.max(1, Math.floor(canvas.width * limit));
                canvas.height = Math.max(1, Math.floor(canvas.height * limit));
            }
            const ctx = canvas.getContext('2d')!;
            if (mode === 'stretch')
                ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            else {
                const factor = (mode === 'cover' ? Math.max : Math.min)(canvas.width / bitmap.width, canvas.height / bitmap.height);
                ctx.drawImage(bitmap, (canvas.width - bitmap.width * factor) / 2, (canvas.height - bitmap.height * factor) / 2, bitmap.width * factor, bitmap.height * factor);
            }
            bitmap.close();
            const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(Error('Das Ersatzbild konnte nicht gelesen werden.')), 'image/png'));
            bytes = new Uint8Array(await blob.arrayBuffer());
            canvas.width = 0;
            canvas.height = 0;
            mime = 'image/png';
        }
        const replaced = await replacePdfImage(source.bytes, image.reference, bytes, mime);
        const sourceId = uid();
        setDocs(current => current.map(d => d.id === documentId ? { ...edit(d, d.pages.map(p => p.source === source.id ? { ...p, source: sourceId } : p), 'Bildobjekt ersetzt'), sources: [...d.sources, { id: sourceId, bytes: replaced }] } : d));
        setNotice('Bildobjekt ersetzt. Mit Rückgängig lässt sich das Original wiederherstellen.');
    };
    const dropPages = (boundary: number) => {
        if (!doc || drag.current < 0)
            return;
        const indices = selection.includes(drag.current) ? selection : [drag.current];
        const result = movePages(doc.pages, indices, boundary);
        if (result.pages.some((p, i) => p.id !== doc.pages[i].id))
            change(result.pages, 'Seiten verschoben');
        setSelection(result.selection);
        setPage((result.selection[0] ?? 0) + 1);
        drag.current = -1;
        setDropTarget(null);
    };
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (pendingImport || layoutOpen) return;
            const editing=e.target instanceof HTMLElement&&(e.target.matches('input,textarea,select')||e.target.isContentEditable);
            if(editing&&!((e.metaKey||e.ctrlKey)&&['o','s','f'].includes(e.key))&&e.key!=='Escape')return;
            if ((e.metaKey || e.ctrlKey) && e.key === 'o') {
                e.preventDefault();
                input.current?.click();
            }
            if ((e.metaKey || e.ctrlKey) && e.key === 's') {
                e.preventDefault();
                if(e.target instanceof HTMLElement&&e.target.matches('.page-note-editor')){e.target.blur();setTimeout(()=>void saveLatest.current(),0);}else void save();
            }
            if ((e.metaKey || e.ctrlKey) && e.key === 'f') {
                e.preventDefault();
                setSearchOpen(true);
            }
            if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
                e.preventDefault();
                update(e.shiftKey ? redo : undo);
            }
            if ((e.key==='Delete'||e.key==='Backspace')&&objectSelection){e.preventDefault();deleteObject();}
            if (e.key === 'Escape') {
                if(e.target instanceof HTMLElement&&e.target.matches('.page-note-editor'))e.target.blur();
                setObjectSelection(null);
                setMobileMenu(false);
                setSettings(false);
                setMenu('');
                setSearchOpen(false);
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    });
    useEffect(() => {
        if (!notice)
            return;
        const t = setTimeout(() => setNotice(''), 5000);
        return () => clearTimeout(t);
    }, [notice]);
    const menuActions: Record<string, {
        label: string;
        action: () => void;
        disabled?: boolean;
    }[]> = { Datei: [{ label: 'Dateien öffnen …', action: () => input.current?.click() }, { label: 'Neues Dokument', action: () => void blank() }, { label: 'Beispieldokument öffnen', action: () => void demo() }, { label: 'Dokument umbenennen', disabled: !doc, action: () => {
                    const name = prompt('Dokumentname', doc?.name);
                    if (name?.trim())
                        update(d => ({ ...d, name: name.trim().replace(/\.pdf$/i, '') + '.pdf' }));
                } }], Bearbeiten: [{ label: 'Rückgängig', action: () => update(undo), disabled: !doc?.past.length }, { label: 'Wiederholen', action: () => update(redo), disabled: !doc?.future.length },{label:'Edit-Suite öffnen',action:()=>openTool('editor','select'),disabled:!doc}], Ansicht: [{ label: 'Seitenübersicht', action: () => setGrid(!grid) }, { label: 'Linke Seitenleiste', action: () => setLeft(!left) }, {label:'Dokumentinformationen',action:()=>openTool('info')},{label:'Bearbeitungsverlauf',action:()=>openTool('history')},{ label: 'Vollbild', action: () => {if(document.fullscreenElement)void document.exitFullscreen();else void document.documentElement.requestFullscreen?.();}}], Dokument: [{label:'Seiten organisieren',action:()=>openTool('organize'),disabled:!doc},{label:'Layout transformieren …',action:()=>openTool('layout'),disabled:!doc},{ label: 'Leerseite einfügen', action: () => mutate('blank'), disabled: !doc },{ label: 'Geöffnete PDFs zusammenführen', action: merge, disabled: docs.length < 2 }], Werkzeuge: [{label:'Objekte auswählen',action:()=>openTool('editor','select'),disabled:!doc},{label:'Textfeld einfügen',action:()=>openTool('editor','text'),disabled:!doc},{label:'Wasserzeichen',action:()=>openTool('watermark'),disabled:!doc},{label:'Stempel einfügen',action:()=>openTool('editor','stamp'),disabled:!doc},{label:'Zeichnen und Formen',action:()=>openTool('editor','draw'),disabled:!doc},{label:'Bild einfügen',action:()=>openTool('editor','image'),disabled:!doc},{label:'Seiten organisieren',action:()=>openTool('organize'),disabled:!doc},{label:'Seiten zuschneiden',action:()=>openTool('crop'),disabled:!doc},{ label: 'Eingebettete Bilder …', action: () => setGallery(true), disabled: !pdf }], Export: [{label:'Exportwerkzeug öffnen',action:()=>openTool('export'),disabled:!doc},{ label: 'Dokument als PDF …', action: () => void save(), disabled: !doc }, { label: 'Auswahl als PDF …', action: () => void save(true), disabled: !doc }, { label: 'Seiten als PNG herunterladen …', action: () => setPageExport(true), disabled: !pdf }], Einstellungen: [{ label: 'Darstellung und lokale Daten', action: () => setSettings(true) }] };
    return <div className="app" onDragOver={e => e.preventDefault()} onDrop={e => {
            if (e.dataTransfer.files.length && !gallery) {
                e.preventDefault();
                void importFiles(e.dataTransfer.files);
            }
        }}>
 <input ref={input} type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp,.pdf" hidden onChange={e => e.target.files && void importFiles(e.target.files)}/>
 <header className="menubar"><div className="brand"><div className="brand-icon"><FileText size={20}/></div><strong>PDF <span>Workbench</span></strong></div><nav aria-label="Hauptmenü" className={mobileMenu?'mobile-open':''}>{Object.keys(menuActions).map(name => <div className="menu-wrap" key={name} onPointerLeave={e => { if (e.pointerType === 'mouse') setMenu(current => current === name ? '' : current); }} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(current => current === name ? '' : current); }}><button aria-expanded={menu === name} aria-controls={`menu-${name}`} className={menu === name ? 'active' : ''} onClick={() => setMenu(menu === name ? '' : name)}>{name}</button>{menu === name && <div className="dropdown" id={`menu-${name}`}>{menuActions[name].map(item => <button key={item.label} disabled={item.disabled} onClick={() => { item.action(); setMenu(''); setMobileMenu(false); }}>{item.label}</button>)}</div>}</div>)}</nav><div className="local-badge"><span />{offline ? 'Offline' : 'Lokal & privat'}<ShieldCheck size={14}/></div><button className="mobile-menu icon-button" aria-label="Hauptmenü öffnen" aria-expanded={mobileMenu} onClick={() => {setMobileMenu(!mobileMenu);setMenu('Werkzeuge');}}><Menu size={20}/></button></header>
 <div className="tabbar"><div className="workspace-label"><Layers size={15}/> Arbeitsbereich</div><div className="tabs">{docs.map(d => <div className={`doc-tab ${d.id === active ? 'active' : ''}`} key={d.id}><button onClick={() => setActive(d.id)}><FileText size={14}/><span>{d.name}</span>{d.revision !== d.savedRevision && <i />}</button><button aria-label={`${d.name} schließen`} onClick={() => close(d.id)}><X size={13}/></button></div>)}</div><IconButton icon={Plus} label="Dateien öffnen" action={() => input.current?.click()}/></div>
 <div className="toolbar"><button className="open-button" aria-label="Dateien öffnen (⌘ O)" onClick={() => input.current?.click()}><FolderOpen size={17}/><span>Öffnen</span><kbd>⌘ O</kbd></button><div className="separator"/><IconButton icon={Undo2} label="Rückgängig (⌘ Z)" action={() => update(undo)} disabled={!doc?.past.length}/><IconButton icon={Redo2} label="Wiederholen (⌘ ⇧ Z)" action={() => update(redo)} disabled={!doc?.future.length}/><div className="separator"/><IconButton icon={MousePointer2} label="Text auswählen" action={() => setHand(false)} selected={!hand}/><IconButton icon={Hand} label="Handwerkzeug" action={() => setHand(true)} selected={hand}/><div className="separator"/><IconButton icon={Minus} label="Verkleinern" action={() => setZoom(z => Math.max(.05, z - .1))}/><button className="zoom-button" title="Zoom · Strg/⌘ + Mausrad über der Vorschau" onClick={() => setZoom(1)}>{Math.round(zoom * 100)} %<ChevronDown size={12}/></button><IconButton icon={Plus} label="Vergrößern" action={() => setZoom(z => Math.min(2, z + .1))}/><IconButton icon={Maximize} label="An Breite anpassen" action={() => setZoom(Math.min(1.5, ((stage.current?.clientWidth || 750) - 100) / (doc ? referenceSize(doc.pages[page-1]||doc.pages[0]).width : 595)))}/><div className="separator desktop-only"/><IconButton icon={RotateCw} label="Auswahl um 90° drehen" action={() => mutate('rotate')} disabled={!doc}/><IconButton icon={Crop} label="Zuschnitt öffnen" action={() => openTool('crop')} disabled={!doc}/><div className="toolbar-spacer"/><IconButton icon={Search} label="Dokument durchsuchen (⌘ F)" action={() => setSearchOpen(!searchOpen)} disabled={!doc}/><button className="primary export-button" onClick={() => void save()} disabled={!doc || !!busy}><Download size={16}/> <span>Exportieren</span><ChevronDown size={13}/></button></div>
 <div className={`body ${!left ? 'hide-left' : ''} ${!right ? 'hide-right' : ''}`}><aside className="rail"><div className="rail-top"><button title="Seiten" aria-label="Seiten" className={left?'active':''} onClick={()=>setLeft(!left)}><Layers size={20}/><span>Seiten</span></button></div><button title="Einstellungen" aria-label="Einstellungen" onClick={() => setSettings(true)}><Settings size={19}/></button></aside>
 {left && <aside className="left-sidebar"><div className="sidebar-title"><strong>Seiten</strong><span>{doc?.pages.length || 0}</span><IconButton icon={PanelLeftClose} label="Seitenleiste schließen" action={() => setLeft(false)}/></div><div className="selection-bar"><button disabled={!doc} onClick={() => setSelection(doc!.pages.map((_, i) => i))}>Alle auswählen</button><button title="Auswahl invertieren" disabled={!doc} onClick={() => setSelection(doc!.pages.map((_, i) => i).filter(i => !selection.includes(i)))}><CheckCheck size={15}/></button></div><div className="thumbnails">{doc ? doc.pages.map((p, i) => <div role="button" tabIndex={0} draggable key={p.id} aria-label={`Seite ${i + 1} auswählen`} aria-pressed={selection.includes(i)} className={`thumbnail ${selection.includes(i) ? 'chosen' : ''} ${dropTarget === i ? 'drop-before' : ''} ${dropTarget === i + 1 && i === doc.pages.length - 1 ? 'drop-after' : ''}`} onDragEnd={() => { drag.current = -1; setDropTarget(null); }} onDragStart={e => { drag.current = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); }} onDragOver={e => { if (drag.current < 0)
                return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; const bounds = e.currentTarget.getBoundingClientRect(); setDropTarget(i + (e.clientY > bounds.top + bounds.height / 2 ? 1 : 0)); const list = e.currentTarget.parentElement; if (list) {
                const box = list.getBoundingClientRect();
                if (e.clientY < box.top + 35)
                    list.scrollTop -= 14;
                else if (e.clientY > box.bottom - 35)
                    list.scrollTop += 14;
            } }} onDrop={e => { e.preventDefault(); const bounds = e.currentTarget.getBoundingClientRect(); dropPages(i + (e.clientY > bounds.top + bounds.height / 2 ? 1 : 0)); }} onClick={e => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey)
                        setSelection(s => s.includes(i) ? s.length > 1 ? s.filter(x => x !== i) : s : [...s, i]);
                    else
                        go(i + 1);
                }} onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ')
                        go(i + 1);
                }}>{dropTarget === i && <span className="drop-label">Hier einfügen</span>}<div className="thumb-paper"><Page pdf={pdfs.get(p.source)} reference={p} num={i + 1} width={110} thumb/><span className="thumb-check"><Check size={11}/></span></div><div className="thumb-label"><span>{i + 1}</span><GripVertical size={12}/></div></div>) : <div className="sidebar-empty"><Layers size={26}/><p>Deine Seiten<br />auf einen Blick.</p></div>}</div><div className="sidebar-footer"><span>{doc ? `${selection.length} ausgewählt` : 'Kein Dokument'}</span><IconButton icon={LayoutGrid} label="Seitenübersicht umschalten" action={() => setGrid(!grid)} selected={grid}/></div></aside>}
 <main className="workspace"><div className="workspace-toolbar"><div><button onClick={() => setGrid(false)} className={!grid ? 'active' : ''}><FileText size={14}/> Dokument</button><button onClick={() => setGrid(true)} className={grid ? 'active' : ''}><LayoutGrid size={14}/> Übersicht</button><button disabled={!pdf} onClick={() => setGallery(true)}><Image size={14}/> Bilder</button><button disabled={!pdf} onClick={() => setPageExport(true)}><Download size={14}/> PNG</button></div><span>{doc?.name || 'Deine lokale PDF-Werkstatt'}</span><button className={`icon-button ${right?'selected':''}`} aria-label="Werkzeugansicht umschalten" title="Werkzeugansicht ein-/ausblenden" aria-expanded={right} onClick={()=>setRight(!right)}><PanelRightClose size={17}/></button></div>
 {searchOpen && <form className="searchbar" onSubmit={e => { e.preventDefault(); if (hits.length)
        goHit(activeHit + 1);
    else
        void find(); }}><Search size={16}/><input autoFocus aria-label="Suchtext" placeholder="Text im Dokument suchen …" value={search} onKeyDown={e => { if (e.key === 'Enter' && e.shiftKey) {
        e.preventDefault();
        goHit(activeHit - 1);
    } }} onChange={e => { setSearch(e.target.value); setHits([]); setActiveHit(0); }}/><span className="search-count" role="status">{searching ? 'Suche …' : search.trim() ? `${hits.length ? activeHit + 1 : 0} / ${hits.length} Treffer` : ''}</span><IconButton icon={ChevronLeft} label="Vorheriger Treffer" action={() => goHit(activeHit - 1)} disabled={!hits.length}/><IconButton icon={ChevronRight} label="Nächster Treffer" action={() => goHit(activeHit + 1)} disabled={!hits.length}/><IconButton icon={X} label="Suche schließen" action={() => setSearchOpen(false)}/></form>}

 <div ref={stage} onScroll={() => {
            if (grid || !stage.current)
                return;
            const top = stage.current.getBoundingClientRect().top + 24;
            const pages = Array.from(stage.current.querySelectorAll<HTMLElement>('[data-page]'));
            const nearest = pages.sort((a, b) => Math.abs(a.getBoundingClientRect().top - top) - Math.abs(b.getBoundingClientRect().top - top))[0];
            if (nearest)
                setPage(Number(nearest.dataset.page));
        }} className={`stage ${grid ? 'grid-view' : ''} ${hand ? 'hand-mode' : ''}`} onPointerDown={e => {
            if (!hand || e.button !== 0)
                return;
            const el = stage.current!;
            el.setPointerCapture(e.pointerId);
            const y = e.clientY, start = el.scrollTop;
            const move = (ev: PointerEvent) => { el.scrollTop = start + y - ev.clientY; };
            const end = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', end); };
            el.addEventListener('pointermove', move);
            el.addEventListener('pointerup', end);
        }}>
 {doc ? doc.pages.map((p, i) => <div className="page-wrap" key={p.id}><div className="page-caption"><span>Seite {i + 1}</span><span>{p.crop ? `Zuschnitt ${p.crop} mm` : ' '}</span></div><Page pdf={pdfs.get(p.source)} reference={p} hits={hits.filter(h => h.pageId === p.id)} activeHit={hits[activeHit]?.id} editMode={right&&tool==='editor'&&!grid?editMode:undefined} defaults={objectDefaults} selectedObject={objectSelection?.pageId===p.id?objectSelection.id:undefined} onSelectObject={id=>chooseObject(p.id,id)} onAnnotations={(annotations,label)=>annotationsChange(p.id,annotations,label)} onObjectCreated={()=>setEditMode('select')} num={i + 1} width={grid ? 190 : referenceSize(p).width * zoom}/>{grid && <button className={selection.includes(i) ? 'page-select selected' : 'page-select'} onClick={() => { setSelection([i]); setPage(i + 1); }}>Seite {i + 1} auswählen</button>}</div>) : <div className="empty-workspace"><div className="empty-art"><div className="paper back"/><div className="paper front"><div className="mini-logo"/><div className="paper-line long"/><div className="paper-line"/><div className="paper-shape"><div /></div><div className="paper-line long"/><div className="paper-line short"/></div><div className="art-badge"><ShieldCheck size={21}/></div></div><h1>Dein Dokument.<br />Dein Arbeitsplatz.</h1><p>PDFs ansehen, Seiten ordnen und präzise bearbeiten.<br />Direkt auf deinem Gerät. Ganz ohne Upload.</p><button className="primary start-button" onClick={() => input.current?.click()}><FolderOpen size={18}/> Dateien öffnen <span>⌘ O</span></button><span className="drop-hint">oder PDF- und Bilddateien hierher ziehen</span><button className="demo-button" onClick={() => void demo()}>Mit Beispieldokument ausprobieren <ArrowRight size={15}/></button><div className="empty-benefits"><span><ShieldCheck size={14}/> Vollständig lokal</span><span><Check size={14}/> Ohne Konto</span></div></div>}
 </div>{doc && <div className="floating-navigation"><IconButton icon={ChevronLeft} label="Vorherige Seite" action={() => go(page - 1)} disabled={page <= 1}/><input aria-label="Aktuelle Seite" type="number" min="1" max={doc.pages.length} value={page} onChange={e => go(Number(e.target.value))}/><span>/ {doc.pages.length}</span><IconButton icon={ChevronRight} label="Nächste Seite" action={() => go(page + 1)} disabled={page >= doc.pages.length}/><div className="separator"/><IconButton icon={LayoutGrid} label="Seitenübersicht" action={() => setGrid(!grid)} selected={grid}/></div>}</main>
 {right && <ToolPanel tool={tool} doc={doc} page={page} selection={selection} setSelection={setSelection} crop={crop} setCrop={setCrop} mutate={mutate} merge={merge} canMerge={docs.length>1} canRender={pdf} save={selected=>void save(selected)} openPng={()=>setPageExport(true)} openImages={()=>setGallery(true)} undo={()=>update(undo)} report={report} mode={editMode} setMode={activateMode} defaults={objectDefaults} setDefaults={setObjectDefaults} selected={selectedObject} chooseObject={id=>doc&&chooseObject(doc.pages[page-1].id,id)} changeObject={changeObject} deleteObject={deleteObject} duplicateObject={duplicateObject} reorderObject={reorderObject} insertImage={file=>void insertImage(file)} applyWatermark={applyWatermark} layout={layout} setLayout={setLayout} transform={()=>void transformDocument()} openLayout={()=>setLayoutOpen(true)}/>}

 </div><footer className="statusbar"><div><span className="status-dot"/>{busy || 'Bereit'}{doc && <><span className="status-divider"/>{doc.revision === doc.savedRevision ? 'Keine ungespeicherten Änderungen' : 'Ungespeicherte Änderungen'}</>}</div><div>{doc && <><span>Seite {page} von {doc.pages.length}</span><span className="status-divider"/><span>{(doc.size / 1024).toFixed(1)} KB</span><span className="status-divider"/></>}<span>{Math.round(zoom * 100)} %</span><span className="status-divider"/><ShieldCheck size={12}/><span>Lokal</span></div></footer>
 <div className="mobile-bottom"><button onClick={() => setLeft(!left)}><Layers size={19}/>Seiten</button><button onClick={() => {setMobileMenu(true);setMenu('Werkzeuge');}}><SlidersHorizontal size={19}/>Werkzeuge</button><button disabled={!doc} onClick={() => mutate('rotate')}><RotateCw size={19}/>Drehen</button><button disabled={!doc} onClick={() => void save()}><Download size={19}/>Export</button></div>
 {pendingImport && <ImportDialog files={pendingImport.files} documentName={pendingImport.targetName} existingPages={pendingImport.existingPages} onChoose={(mode,documents,name) => {
        const pending = pendingImport;
        setPendingImport(null);
        if(mode&&documents){try{importPrepared(documents,mode==='append'?pending.targetId:undefined,name);}catch(e){report(e);}}
    }}/>}
 {layoutOpen && doc && <LayoutDialog document={doc} options={layout} onOptions={setLayout} comments={layoutComments} onComment={(id,text)=>setLayoutComments(current=>({...current,[id]:text}))} onClose={()=>{abort.current?.abort();setLayoutOpen(false);}} onApply={()=>void transformDocument()} applying={!!busy}/>}

 {notice && <div className="toast" role="status"><Check size={17}/>{notice}<button onClick={() => setNotice('')} aria-label="Hinweis schließen"><X size={14}/></button></div>}
 {error && <div className="modal-backdrop"><div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="error-title"><h2 id="error-title">Aktion nicht möglich</h2><p>{error.includes('encrypted') ? 'Dieses PDF ist verschlüsselt. Passwortgeschützte PDFs werden in dieser Version noch nicht unterstützt.' : error}</p><button className="primary" autoFocus onClick={() => setError('')}>Verstanden</button></div></div>}
 {busy && <div className="busy-overlay" role="status"><LoaderCircle className="spin" size={18}/>{busy}{abort.current && <button onClick={() => abort.current?.abort()}>Abbrechen</button>}</div>}
 {gallery && doc && <ImageGallery doc={doc} pdfs={pdfs} onClose={() => setGallery(false)} onReplace={replaceImage} onPage={n => { go(n); }}/>}
 {pageExport && doc && <PageExportDialog current={page} count={doc.pages.length} selected={selection} onClose={() => setPageExport(false)} onExport={(indices, dpi) => void exportImages(indices, dpi)}/>}
 {settings && <div className="modal-backdrop" onClick={() => setSettings(false)}><div className="modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={e => e.stopPropagation()}><div className="modal-title"><h2 id="settings-title">Einstellungen</h2><IconButton icon={X} label="Einstellungen schließen" action={() => setSettings(false)}/></div><label className="field-label">Darstellung</label><div className="theme-options">{[{ id: 'light', icon: Sun, label: 'Hell' }, { id: 'dark', icon: Moon, label: 'Dunkel' }, { id: 'system', icon: Monitor, label: 'System' }].map(t => <button key={t.id} className={theme === t.id ? 'selected' : ''} onClick={() => setTheme(t.id)}><t.icon size={20}/>{t.label}</button>)}</div><h3>Offline & Updates</h3><button className="secondary" onClick={()=>{requestPwaUpdateCheck();setNotice('Updateprüfung gestartet. Gefundene Updates werden automatisch installiert.');}}>Jetzt nach Updates suchen</button><p>{offlineReady?'Für die Offline-Nutzung installiert.':'Offline-Installation wird beim nächsten Online-Start vorbereitet.'} Updates werden beim Öffnen der App oder über die Schaltfläche geprüft. Geöffnete Dokumente verhindern ein automatisches Neuladen.</p><h3>Lokale Daten</h3><p>Dokumente werden nur im Arbeitsspeicher gehalten. Beim Schließen der App werden sie freigegeben. Gespeichert wird lediglich die Darstellung.</p><button className="secondary" onClick={() => { localStorage.clear(); setTheme('system'); setNotice('Einstellungen zurückgesetzt.'); }}>Einstellungen zurücksetzen</button><div className="settings-shortcuts"><h3>Tastaturkürzel</h3><p>Vorschau zoomen <kbd>Strg / ⌘ + Mausrad</kbd></p><p>Datei öffnen <kbd>⌘ / Ctrl O</kbd></p><p>PDF exportieren <kbd>⌘ / Ctrl S</kbd></p><p>Text suchen <kbd>⌘ / Ctrl F</kbd></p><p>Rückgängig <kbd>⌘ / Ctrl Z</kbd></p></div></div></div>}
 </div>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);

