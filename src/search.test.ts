import { describe, it, expect } from 'vitest';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { indexText, findTextMatches } from './search';
const item = (str: string, x: number, y = 100, width = str.length * 5, hasEOL = false): TextItem => ({ str, dir: 'ltr', transform: [10, 0, 0, 10, x, y], width, height: 10, fontName: 'test', hasEOL });
describe('Textsuche mit genauen Zeichenbereichen', () => {
    it('findet jedes einzelne Vorkommen und ignoriert Großschreibung', () => { expect(findTextMatches('PDF pdf Pdf', 'pDf', 'page').map(h => [h.start, h.end])).toEqual([[0, 3], [4, 7], [8, 11]]); });
    it('findet Wörter, die aus mehreren PDF-Textobjekten bestehen', () => { const { text, runs } = indexText({ items: [item('Werk', 0, 100, 20), item('bank', 20)] }); expect(text).toBe('Werkbank'); const [hit] = findTextMatches(text, 'Werkbank', 'p'); expect(hit).toMatchObject({ start: 0, end: 8 }); expect(runs).toEqual([{ text: 'Werk', start: 0, end: 4 }, { text: 'bank', start: 4, end: 8 }]); });
    it('behält Wortabstände und findet Sätze über Zeilenumbrüche', () => { const { text } = indexText({ items: [item('Gute', 0, 100, 20), item('Ideen', 25, 100, 25, true), item('bleiben.', 0, 85)] }); expect(text).toBe('Gute Ideen\nbleiben.'); expect(findTextMatches(text, 'Ideen bleiben', 'p')).toHaveLength(1); });
    it('berücksichtigt Silbentrennung und Unicode-Ligaturen', () => { expect(findTextMatches('Bearbei-\ntung mit ﬁnalen PDFs', 'bearbeitung', 'p')[0]).toMatchObject({ start: 0, end: 13 }); expect(findTextMatches('ﬁnal', 'final', 'p')[0]).toMatchObject({ start: 0, end: 4 }); });
    it('behandelt Sonderzeichen als Text statt regulären Ausdruck', () => { expect(findTextMatches('A+B und AAB', 'A+B', 'p')).toHaveLength(1); expect(findTextMatches('Text', '  ', 'p')).toEqual([]); });
});
