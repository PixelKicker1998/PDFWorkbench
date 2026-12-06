import { describe, expect, it } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { TextContent } from 'pdfjs-dist/types/src/display/api';
import { createDemo } from './pdf';
import { readPageText } from './pdf-text';
import { indexText, findTextMatches } from './search';

describe('Textebene ohne ReadableStream-Async-Iterator (Safari)', () => {
    it('reproduziert den PDF.js-Fehler und liest dieselbe echte PDF anschließend korrekt', async () => {
        const pdf = await getDocument({
            data: await createDemo(),
            standardFontDataUrl: new URL('../node_modules/pdfjs-dist/standard_fonts/', import.meta.url).pathname,
        }).promise;
        try {
            const page = await pdf.getPage(1);
            const nativeStream = page.streamTextContent.bind(page);
            const streams: ReadableStream[] = [];
            page.streamTextContent = options => {
                const stream = nativeStream(options);
                // Safari provides getReader(), but no async iterator for `for await`.
                Object.defineProperty(stream, Symbol.asyncIterator, { value: undefined });
                streams.push(stream);
                return stream;
            };
            await expect(page.getTextContent()).rejects.toThrow(TypeError);
            const content = await readPageText(page);
            const text = indexText(content).text;
            expect(text).toContain('Raum für gute Ideen.');
            expect(findTextMatches(text, 'Dokument', 'page')).toHaveLength(3);
            expect(streams.at(-1)!.locked).toBe(false);
        }
        finally {
            await pdf.destroy();
        }
    });

    it('führt mehrere Textblöcke einschließlich Schriften und Sprache zusammen', async () => {
        const style = { ascent: .8, descent: -.2, vertical: false };
        const chunks: TextContent[] = [
            { items: [{ type: 'beginMarkedContent', id: 'a' }], styles: { first: { ...style, fontFamily: 'sans-serif' } }, lang: null },
            { items: [{ type: 'endMarkedContent', id: 'a' }], styles: { second: { ...style, fontFamily: 'serif' } }, lang: 'de-DE' },
        ];
        const stream = new ReadableStream({ start(controller) { chunks.forEach(chunk => controller.enqueue(chunk)); controller.close(); } });
        Object.defineProperty(stream, Symbol.asyncIterator, { value: undefined });
        const content = await readPageText({ isPureXfa: false, streamTextContent: () => stream, getTextContent: async () => { throw Error('Nicht kompatibler Aufruf'); } });
        expect(content.items).toEqual(chunks.flatMap(chunk => chunk.items));
        expect(Object.keys(content.styles)).toEqual(['first', 'second']);
        expect(content.lang).toBe('de-DE');
        expect(stream.locked).toBe(false);
    });

    it('gibt den Reader auch bei beschädigten Textdaten wieder frei', async () => {
        const stream = new ReadableStream({ start(controller) { controller.error(Error('Textdaten beschädigt')); } });
        await expect(readPageText({ isPureXfa: false, streamTextContent: () => stream, getTextContent: async () => { throw Error('Unerwartet'); } })).rejects.toThrow('Textdaten beschädigt');
        expect(stream.locked).toBe(false);
    });

    it('behält den gesonderten PDF.js-Pfad für reine XFA-Dokumente bei', async () => {
        const content: TextContent = { items: [], styles: {}, lang: null };
        expect(await readPageText({ isPureXfa: true, getTextContent: async () => content, streamTextContent: () => { throw Error('XFA hat keinen PDF-Textstream'); } })).toBe(content);
    });
});
