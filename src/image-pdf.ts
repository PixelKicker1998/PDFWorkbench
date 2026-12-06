import { PDFDocument, PDFName, PDFRawStream, PDFRef } from 'pdf-lib';
export function parseImageRef(value: string | undefined) { const match = value?.match(/^(\d+)R(\d*)$/); return match ? { number: Number(match[1]), generation: Number(match[2] || 0) } : undefined; }
export function originalImage(doc: PDFDocument, reference: string) {
    const ref = parseImageRef(reference);
    if (!ref)
        return undefined;
    const object = doc.context.lookup(PDFRef.of(ref.number, ref.generation));
    if (!(object instanceof PDFRawStream))
        return undefined;
    const filter = object.dict.get(PDFName.of('Filter'))?.toString();
    const color = object.dict.get(PDFName.of('ColorSpace'))?.toString() || 'Nicht angegeben';
    const transparency = object.dict.has(PDFName.of('SMask')) || object.dict.has(PDFName.of('Mask'));
    // A bare DCT stream is already a JPEG file. Other PDF streams are not PNG files.
    const jpeg = filter === '/DCTDecode' ? object.contents.slice() : undefined;
    return { jpeg, color, transparency, compressedSize: object.contents.length, filter: filter || 'Unkomprimiert' };
}
export async function replaceImageObject(bytes: Uint8Array, reference: string, replacement: Uint8Array, mime: string) {
    const doc = await PDFDocument.load(bytes);
    const ref = parseImageRef(reference);
    if (!ref)
        throw Error('Inline-Bilder lassen sich noch nicht direkt ersetzen.');
    const target = PDFRef.of(ref.number, ref.generation), object = doc.context.lookup(target);
    if (!(object instanceof PDFRawStream) || object.dict.get(PDFName.of('Subtype'))?.toString() !== '/Image')
        throw Error('Das ursprüngliche Bildobjekt wurde nicht gefunden.');
    const image = mime === 'image/jpeg' ? await doc.embedJpg(replacement) : await doc.embedPng(replacement);
    await image.embed();
    const stream = doc.context.lookup(image.ref);
    if (!stream)
        throw Error('Das Ersatzbild konnte nicht eingebettet werden.');
    // Rebind the existing indirect image object: all uses keep their original transforms.
    // The new image's own SMask is retained; the original mask must not be inherited.
    doc.context.assign(target, stream);
    return doc.save();
}
