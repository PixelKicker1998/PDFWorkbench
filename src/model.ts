export type PageRef = {
    id: string;
    source: string;
    index: number;
    rotation: number;
    crop?: number;
    blank?: boolean;
    annotations?: Annotation[];
    displaySize?: { width: number; height: number };
};
export type AnnotationKind = 'text' | 'note' | 'watermark' | 'stamp' | 'draw' | 'rectangle' | 'ellipse' | 'line' | 'arrow' | 'highlight' | 'image';
export type Annotation = {
    id: string;
    kind: AnnotationKind;
    x: number; y: number; width: number; height: number;
    color: string; opacity: number; strokeWidth: number;
    label?: string;
    text?: string; fontSize: number; bold?: boolean;
    font?: 'sans' | 'serif' | 'mono'; angle?: number;
    points?: { x: number; y: number }[];
    image?: string;
    textRaster?: string;
};
export type Source = {
    id: string;
    bytes: Uint8Array;
};
export type Snapshot = {
    pages: PageRef[];
    label: string;
};
export type WorkDoc = {
    id: string;
    name: string;
    sources: Source[];
    pages: PageRef[];
    past: Snapshot[];
    future: Snapshot[];
    revision: number;
    savedRevision: number;
    size: number;
};
export const uid = () => crypto.randomUUID();
export function referenceSize(page: PageRef) {
    const base=page.displaySize||{width:595.28,height:841.89}, margin=(page.crop||0)*72/25.4;
    return {width:(page.rotation%180?base.height:base.width)-2*margin,height:(page.rotation%180?base.width:base.height)-2*margin};
}
export function rotateReference(page:PageRef, angle:number):PageRef {
    const size=referenceSize(page), clockwise=((angle%360)+360)%360;
    let annotations=page.annotations;
    for(let n=0;n<clockwise;n+=90){const oldWidth=n%180?size.height:size.width,oldHeight=n%180?size.width:size.height;annotations=annotations?.map(a=>{const width=a.width*oldWidth/oldHeight,height=a.height*oldHeight/oldWidth;return {...a,x:1-a.y-a.height/2-width/2,y:a.x+a.width/2-height/2,width,height,fontSize:a.fontSize*oldWidth/oldHeight,strokeWidth:a.strokeWidth*oldWidth/oldHeight,angle:((a.angle||0)+90)%360};});}
    return {...page,rotation:(page.rotation+clockwise)%360,annotations};
}
export function cropReference(page:PageRef,crop:number):PageRef {
    const old=referenceSize(page),margin=(crop-(page.crop||0))*72/25.4,width=old.width-2*margin,height=old.height-2*margin;
    if(width<=0||height<=0)throw Error('Der Zuschnitt ist größer als die Seite.');
    return {...page,crop,annotations:page.annotations?.map(a=>({...a,x:(a.x*old.width-margin)/width,y:(a.y*old.height-margin)/height,width:a.width*old.width/width,height:a.height*old.height/height,fontSize:a.fontSize*old.width/width,strokeWidth:a.strokeWidth*old.width/width}))};
}
export function selectRange(input: string, count: number): number[] {
    const selected = new Set<number>();
    for (const part of input.split(',')) {
        const match = part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
        if (!match)
            throw Error('Seitenbereich ungültig. Beispiel: 1–3, 5');
        const a = Number(match[1]), b = Number(match[2] ?? a);
        if (a < 1 || b > count || a > b)
            throw Error(`Seiten müssen zwischen 1 und ${count} liegen.`);
        for (let n = a; n <= b; n++)
            selected.add(n - 1);
    }
    return [...selected].sort((a, b) => a - b);
}
export function edit(doc: WorkDoc, pages: PageRef[], label: string): WorkDoc { return { ...doc, pages, past: [...doc.past, { pages: doc.pages, label }].slice(-30), future: [], revision: doc.revision + 1 }; }
export function appendDocument(doc: WorkDoc, incoming: WorkDoc): WorkDoc {
    return {
        ...edit(doc, [...doc.pages, ...incoming.pages], 'PDF angehängt'),
        sources: [...doc.sources, ...incoming.sources],
        size: doc.size + incoming.size,
    };
}
export function undo(doc: WorkDoc): WorkDoc { const previous = doc.past.at(-1); return previous ? { ...doc, pages: previous.pages, past: doc.past.slice(0, -1), future: [...doc.future, { pages: doc.pages, label: previous.label }], revision: doc.revision + 1 } : doc; }
export function redo(doc: WorkDoc): WorkDoc { const next = doc.future.at(-1); return next ? { ...doc, pages: next.pages, past: [...doc.past, { pages: doc.pages, label: next.label }], future: doc.future.slice(0, -1), revision: doc.revision + 1 } : doc; }
/** Insert selected pages at a boundary in the original sequence (0..length). */
export function movePages(pages: PageRef[], indices: number[], boundary: number) {
    const selected = new Set(indices);
    const moved = pages.filter((_, i) => selected.has(i));
    const remaining = pages.filter((_, i) => !selected.has(i));
    const insertion = Math.max(0, Math.min(remaining.length, boundary - indices.filter(i => i < boundary).length));
    remaining.splice(insertion, 0, ...moved);
    return { pages: remaining, selection: moved.map((_, i) => insertion + i) };
}
export function blankPageSize(reference: PageRef) {
    const margin = (reference.crop || 0) * 72 / 25.4;
    const width = 595.28 - 2 * margin, height = 841.89 - 2 * margin;
    if (width <= 0 || height <= 0)
        throw Error('Der Zuschnitt ist größer als die Seite.');
    return reference.rotation % 180 ? { width: height, height: width } : { width, height };
}
