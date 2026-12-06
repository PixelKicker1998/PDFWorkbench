import { PDFDocument, degrees, StandardFonts, rgb, PDFName, PDFNumber } from 'pdf-lib';
import { samplePng } from './demoImage';
import { paintAnnotations } from './annotations-pdf';
import type { Source, PageRef } from './model';
export async function buildPdf(sources: Source[], pages: PageRef[]) {
    const output = await PDFDocument.create();
    const loaded = new Map<string, PDFDocument>();
    const needed = new Set(pages.filter(p => !p.blank).map(p => p.source));
    for (const source of sources) {
        if (needed.has(source.id))
            loaded.set(source.id, await PDFDocument.load(source.bytes));
    }
    const copied = new Map<string, import('pdf-lib').PDFPage>();
    for (const [sourceId, source] of loaded) {
        const refs = pages.filter(p => !p.blank && p.source === sourceId);
        const batch = await output.copyPages(source, refs.map(p => p.index));
        refs.forEach((ref, index) => copied.set(ref.id, batch[index]));
    }
    for (const ref of pages) {
        const source = loaded.get(ref.source);
        if (!ref.blank && !source)
            throw Error('Quelldokument fehlt.');
        const page = ref.blank ? output.addPage([595.28, 841.89]) : copied.get(ref.id)!;
        page.setRotation(degrees((page.getRotation().angle + ref.rotation) % 360));
        if (ref.crop) {
            const unit = page.node.lookupMaybe(PDFName.of('UserUnit'), PDFNumber)?.asNumber() || 1;
            const box = page.getCropBox(), margin = ref.crop * 72 / 25.4 / unit;
            if (margin * 2 >= Math.min(box.width, box.height))
                throw Error('Der Zuschnitt ist größer als die Seite.');
            page.setCropBox(box.x + margin, box.y + margin, box.width - margin * 2, box.height - margin * 2);
        }
        if (ref.annotations?.length)
            await paintAnnotations(output, page, ref.annotations);
        if (!ref.blank)
            output.addPage(page);
    }
    return output.save();
}
export async function createDemo() {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const raster = await doc.embedPng(samplePng());
    const titles = ['Raum für gute Ideen.', 'Ein klarer Ausgangspunkt.', 'Vom Gedanken zum Entwurf.', 'Was als Nächstes kommt.'];
    for (let i = 0; i < 4; i++) {
        const p = doc.addPage([595.28, 841.89]);
        p.drawRectangle({ x: 0, y: 0, width: 595.28, height: 841.89, color: rgb(.98, .975, .955) });
        p.drawText('STUDIO / WORKBENCH', { x: 52, y: 775, size: 11, font: bold, color: rgb(.1, .34, .29) });
        p.drawText('Notizen zur Gestaltung', { x: 52, y: 730, size: 12, font, color: rgb(.35, .38, .35) });
        p.drawText(titles[i], { x: 52, y: 632, size: 30, font: bold, color: rgb(.12, .2, .17) });
        p.drawText('Ein Beispieldokument zum Entdecken und Bearbeiten.', { x: 52, y: 596, size: 12, font, color: rgb(.35, .4, .36) });
        p.drawImage(raster, { x: 52, y: 260, width: 491, height: 280 });
        p.drawText('Gedanken festhalten. Perspektiven wechseln.', { x: 52, y: 212, size: 14, font: bold, color: rgb(.12, .2, .17) });
        p.drawText('Dieses Dokument wurde lokal in PDF Workbench erstellt.', { x: 52, y: 184, size: 11, font, color: rgb(.35, .4, .36) });
        p.drawLine({ start: { x: 52, y: 85 }, end: { x: 543, y: 85 }, thickness: .6, color: rgb(.7, .73, .68) });
        p.drawText('BEISPIELDOKUMENT', { x: 52, y: 61, size: 9, font, color: rgb(.35, .4, .36) });
        p.drawText(`${i + 1} / 4`, { x: 517, y: 61, size: 9, font, color: rgb(.35, .4, .36) });
    }
    return doc.save();
}
