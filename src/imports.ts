import { PDFDocument, PDFName, PDFNumber } from 'pdf-lib';
import type { WorkDoc } from './model';
import { uid } from './model';

export async function prepareImportFile(file: File): Promise<WorkDoc> {
    let bytes = new Uint8Array(await file.arrayBuffer());
    let name = file.name;
    if (file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name)) {
        const document = await PDFDocument.create();
        const jpeg = /image\/jpe?g/i.test(file.type) || /\.jpe?g$/i.test(file.name);
        if (!jpeg && file.type !== 'image/png' && !/\.png$/i.test(file.name)) {
            const bitmap = await createImageBitmap(file);
            try {
                const canvas = window.document.createElement('canvas');
                canvas.width = bitmap.width; canvas.height = bitmap.height;
                canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
                const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(Error('Das Bild konnte nicht konvertiert werden.')), 'image/png'));
                bytes = new Uint8Array(await blob.arrayBuffer());
            } finally { bitmap.close(); }
        }
        const image = jpeg ? await document.embedJpg(bytes) : await document.embedPng(bytes);
        const page = document.addPage([image.width, image.height]);
        page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
        bytes = new Uint8Array(await document.save());
        name = name.replace(/\.[^.]+$/, '') + '.pdf';
    }
    const parsed = await PDFDocument.load(bytes);
    if (!parsed.getPageCount()) throw Error('Das Dokument enthält keine Seiten.');
    const source = uid();
    return { id: uid(), name, sources: [{ id: source, bytes }], pages: parsed.getPages().map((page, index) => {
        const box = page.getCropBox(), unit = page.node.lookupMaybe(PDFName.of('UserUnit'), PDFNumber)?.asNumber() || 1;
        return { id: uid(), source, index, rotation: 0, displaySize: { width: (page.getRotation().angle % 180 ? box.height : box.width) * unit, height: (page.getRotation().angle % 180 ? box.width : box.height) * unit } };
    }), past: [], future: [], revision: 0, savedRevision: 0, size: bytes.length };
}

export function combineImports(documents: WorkDoc[], name?: string): WorkDoc {
    if (!documents.length) throw Error('Wähle mindestens eine Datei aus.');
    const title = name?.trim() || (documents.length === 1 ? documents[0].name : documents[0].name.replace(/\.pdf$/i, '') + ' – Sammlung.pdf');
    return { id: uid(), name: title.replace(/\.pdf$/i, '') + '.pdf', sources: documents.flatMap(d => d.sources), pages: documents.flatMap(d => d.pages), past: [], future: [], revision: documents.length > 1 || title !== documents[0].name ? 1 : 0, savedRevision: 0, size: documents.reduce((sum, d) => sum + d.size, 0) };
}

export function moveImport<T>(items: T[], from: number, to: number) {
    if (from < 0 || from >= items.length || to < 0 || to >= items.length || from === to) return items;
    const result = [...items], [item] = result.splice(from, 1);
    result.splice(to, 0, item);
    return result;
}
