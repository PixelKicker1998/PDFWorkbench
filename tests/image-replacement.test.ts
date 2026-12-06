import { describe, it, expect } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { PDFDocument, PDFName, PDFRawStream, PDFNumber, PDFDict } from 'pdf-lib';
import { replaceImageObject, originalImage, parseImageRef } from '../src/image-pdf';
import { samplePng } from '../src/demoImage';
import { createDemo, buildPdf } from '../src/pdf';
import { movePages } from '../src/model';
describe('Echte PDF-Bildersetzung', () => {
    it('ersetzt ein mehrfach verwendetes Bildobjekt und erhält Seiten, Text und Transformationen', async () => {
        const doc = await PDFDocument.create();
        const image = await doc.embedPng(samplePng(20, 10));
        for (let i = 0; i < 2; i++) {
            const p = doc.addPage([300, 400]);
            p.drawText('Text bleibt erhalten');
            p.drawImage(image, { x: 20 + i * 10, y: 50, width: 200, height: 100 });
        }
        const original = await doc.save(), reference = `${image.ref.objectNumber}R${image.ref.generationNumber}`;
        const replaced = await replaceImageObject(original, reference, samplePng(40, 30, true), 'image/png');
        const result = await PDFDocument.load(replaced);
        const stream = result.context.lookup(image.ref) as PDFRawStream;
        expect(stream.dict.lookup(PDFName.of('Width'), PDFNumber).asNumber()).toBe(40);
        expect(stream.dict.lookup(PDFName.of('Height'), PDFNumber).asNumber()).toBe(30);
        expect(result.getPageCount()).toBe(2);
        for (const page of result.getPages()) {
            const objects = page.node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
            expect(objects.values().some(ref => ref.toString() === image.ref.toString())).toBe(true);
        }
        const originalDoc = await PDFDocument.load(original);
        expect((originalDoc.context.lookup(image.ref) as PDFRawStream).dict.lookup(PDFName.of('Width'), PDFNumber).asNumber()).toBe(20);
        expect(originalImage(result, reference)?.jpeg).toBeUndefined();
    });
    it('weist unbekannte Referenzen und Inline-Bilder verständlich ab', async () => { const d = await PDFDocument.create(); d.addPage(); await expect(replaceImageObject(await d.save(), 'inline', samplePng(), 'image/png')).rejects.toThrow('Inline'); expect(parseImageRef('15R2')).toEqual({ number: 15, generation: 2 }); });
    it('erzeugt Browser-Testdateien mit einem auf vier Seiten wiederverwendeten Bild', async () => { mkdirSync('test-results', { recursive: true }); const bytes = await createDemo(); writeFileSync('test-results/images.pdf', bytes); writeFileSync('test-results/replacement.png', samplePng(120, 80, true)); const doc = await PDFDocument.load(bytes); expect(doc.getPageCount()).toBe(4); const refs = doc.getPages().map(page => page.node.Resources()!.lookup(PDFName.of('XObject'), PDFDict).values()[0].toString()); expect(new Set(refs).size).toBe(1); });
});
describe('Einfügegrenzen beim Verschieben', () => {
    const pages = Array.from({ length: 5 }, (_, i) => ({ id: String(i), source: 's', index: i, rotation: 0 }));
    it('fügt hinter der Zielseite ein und berücksichtigt entfernte Seiten', () => { expect(movePages(pages, [0], 3).pages.map(p => p.index)).toEqual([1, 2, 0, 3, 4]); });
    it('verschiebt eine Mehrfachauswahl ans Dokumentende', () => { const moved = movePages(pages, [1, 3], 5); expect(moved.pages.map(p => p.index)).toEqual([0, 2, 4, 1, 3]); expect(moved.selection).toEqual([3, 4]); });
    it('ändert die Reihenfolge beim Ablegen an derselben Stelle nicht', () => { expect(movePages(pages, [1, 2], 2).pages).toEqual(pages); });
});
describe('Bildressourcen im exportierten PDF', () => {
    it('behält gemeinsam verwendete Bildressourcen bei und dreht Duplikate unabhängig', async () => {
        const doc = await PDFDocument.create();
        const image = await doc.embedPng(samplePng(20, 10));
        const page = doc.addPage([300, 400]);
        page.drawImage(image, { x: 10, y: 20, width: 200, height: 100 });
        const bytes = await buildPdf([{ id: 's', bytes: await doc.save() }], [{ id: 'a', source: 's', index: 0, rotation: 90 }, { id: 'b', source: 's', index: 0, rotation: 270 }]);
        const reopened = await PDFDocument.load(bytes);
        expect(reopened.getPages().map(p => p.getRotation().angle)).toEqual([90, 270]);
        const refs = reopened.getPages().map(p => p.node.Resources()!.lookup(PDFName.of('XObject'), PDFDict).values()[0].toString());
        expect(refs[0]).toBe(refs[1]);
    });
});
describe('Physische Crop-Abmessungen', () => {
    it('berücksichtigt UserUnit beim Export in Millimetern', async () => {
        const doc = await PDFDocument.create();
        const page = doc.addPage([300, 400]);
        page.node.set(PDFName.of('UserUnit'), PDFNumber.of(2));
        const bytes = await buildPdf([{ id: 's', bytes: await doc.save() }], [{ id: 'p', source: 's', index: 0, rotation: 0, crop: 10 }]);
        const output = await PDFDocument.load(bytes);
        expect(output.getPage(0).getCropBox().width).toBeCloseTo(300 - 10 * 72 / 25.4);
    });
});
