import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { appendDocument, redo, undo } from './model';
import type { WorkDoc } from './model';
import { buildPdf } from './pdf';
import { combineImports, moveImport, prepareImportFile } from './imports';
import { samplePng } from './demoImage';

async function document(id: string, widths: number[]): Promise<WorkDoc> {
    const pdf = await PDFDocument.create();
    widths.forEach(width => pdf.addPage([width, 500]));
    const bytes = await pdf.save();
    return { id, name: `${id}.pdf`, sources: [{ id, bytes }], pages: widths.map((_, index) => ({ id: `${id}-${index}`, source: id, index, rotation: 0 })), size: bytes.length, revision: 0, savedRevision: 0, past: [], future: [] };
}

describe('PDF anhängen', () => {
    it('behält den aktiven Tab und exportiert alte und neue Seiten in Reihenfolge', async () => {
        const original = await document('original', [200, 300]);
        const incoming = await document('incoming', [400, 450]);
        const appended = appendDocument(original, incoming);
        expect(appended.id).toBe(original.id);
        expect(appended.name).toBe(original.name);
        expect(appended.size).toBe(original.size + incoming.size);
        expect(appended.revision).not.toBe(appended.savedRevision);
        const exported = await PDFDocument.load(await buildPdf(appended.sources, appended.pages));
        expect(exported.getPages().map(page => page.getWidth())).toEqual([200, 300, 400, 450]);
        expect(original.pages).toHaveLength(2);
        expect(incoming.pages).toHaveLength(2);
    });

    it('stellt angehängte Quellen nach Undo und Redo wieder exportierbar her', async () => {
        const original = await document('original', [200]);
        const appended = appendDocument(original, await document('incoming', [400]));
        const restored = undo(appended);
        expect(restored.pages).toEqual(original.pages);
        const redone = redo(restored);
        const exported = await PDFDocument.load(await buildPdf(redone.sources, redone.pages));
        expect(exported.getPages().map(page => page.getWidth())).toEqual([200, 400]);
    });
});


describe('Mehrfachimport mit Reihenfolge', () => {
    it('fügt alle Seiten der sortierten Dateien in genau einem Dokument zusammen', async () => {
        const a = await document('erstes', [200, 250]), b = await document('zweites', [400]);
        const ordered = moveImport([a, b], 1, 0), combined = combineImports(ordered, 'Meine Sammlung');
        const exported = await PDFDocument.load(await buildPdf(combined.sources, combined.pages));
        expect(combined.name).toBe('Meine Sammlung.pdf');
        expect(exported.getPages().map(page => page.getWidth())).toEqual([400, 200, 250]);
        expect(combined.sources).toHaveLength(2);
        expect(combined.revision).not.toBe(combined.savedRevision);
        expect(a.pages).toHaveLength(2);
        expect(moveImport([a,b],0,-1)).toEqual([a,b]);
    });
    it('bereitet ein Bild und eine PDF gemeinsam vor und kann sie als einen Schritt anhängen', async () => {
        const original = await document('bestehend', [100]);
        const incoming = await document('import', [300, 350]);
        const pdfFile = new File([new Uint8Array(incoming.sources[0].bytes)], 'import.pdf', { type:'application/pdf' });
        const imageFile = new File([new Uint8Array(samplePng())], 'bild.png', { type:'image/png' });
        const prepared = await Promise.all([prepareImportFile(pdfFile), prepareImportFile(imageFile)]);
        expect(prepared.map(d=>d.pages.length)).toEqual([2,1]);
        const appended = appendDocument(original, combineImports(prepared));
        expect(appended.pages).toHaveLength(4);
        expect(undo(appended).pages).toHaveLength(1);
        const result = await PDFDocument.load(await buildPdf(appended.sources, appended.pages));
        expect(result.getPageCount()).toBe(4);
    });
});


describe('Randloser Bildimport', () => {
    it('übernimmt die Bildabmessungen ohne A4-Skalierung und ohne Seitenrand', async () => {
        const bytes = new Uint8Array(samplePng());
        const reference = await PDFDocument.create();
        const image = await reference.embedPng(bytes);
        const imported = await prepareImportFile(new File([bytes], 'original.png', {type:'image/png'}));
        const pdf = await PDFDocument.load(imported.sources[0].bytes);
        expect(pdf.getPage(0).getSize()).toEqual({width:image.width,height:image.height});
        expect(pdf.getPage(0).getCropBox()).toEqual({x:0,y:0,width:image.width,height:image.height});
        expect(imported.pages[0].displaySize).toEqual({width:image.width,height:image.height});
        const roundtrip = await PDFDocument.load(await buildPdf(imported.sources, imported.pages));
        expect(roundtrip.getPage(0).getSize()).toEqual({width:image.width,height:image.height});
    });
});
