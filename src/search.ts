import type { TextContent, TextItem } from 'pdfjs-dist/types/src/display/api';
export type SearchHit = {
    id: string;
    pageId: string;
    start: number;
    end: number;
};
export type TextRun = {
    text: string;
    start: number;
    end: number;
};
export function indexText(content: Pick<TextContent, 'items'>) {
    let text = '';
    const runs: TextRun[] = [];
    let previous: TextItem | undefined;
    for (const item of content.items) {
        if (!('str' in item))
            continue;
        if (previous) {
            const fontSize = Math.max(Math.hypot(previous.transform[2], previous.transform[3]), 1);
            const lineChange = Math.abs(item.transform[5] - previous.transform[5]) > fontSize * .5;
            const gap = item.transform[4] - (previous.transform[4] + previous.width);
            if (previous.hasEOL || lineChange)
                text += '\n';
            else if (gap > fontSize * .12 && !/\s$/.test(text) && !/^\s/.test(item.str))
                text += ' ';
        }
        const start = text.length;
        text += item.str;
        runs.push({ text: item.str, start, end: text.length });
        previous = item;
    }
    return { text, runs };
}
export function normalizeSearch(text: string) {
    let value = '';
    const offsets: number[] = [];
    for (let i = 0; i < text.length;) {
        const char = String.fromCodePoint(text.codePointAt(i)!);
        if (char === '-' && /^\s*\n\s*/.test(text.slice(i + 1))) {
            const gap = text.slice(i + 1).match(/^\s*\n\s*/)![0];
            i += 1 + gap.length;
            continue;
        }
        const normalized = char.normalize('NFKC').toLocaleLowerCase('de');
        for (const c of normalized) {
            if (/\s/u.test(c)) {
                if (value && !value.endsWith(' ')) {
                    value += ' ';
                    offsets.push(i);
                }
            }
            else {
                value += c;
                for (let n = 0; n < c.length; n++)
                    offsets.push(i);
            }
        }
        i += char.length;
    }
    return { value, offsets };
}
export function findTextMatches(text: string, query: string, pageId: string): SearchHit[] {
    const haystack = normalizeSearch(text), needle = normalizeSearch(query.trim()).value.trim();
    if (!needle)
        return [];
    const hits: SearchHit[] = [];
    let start = 0;
    while ((start = haystack.value.indexOf(needle, start)) !== -1) {
        const first = haystack.offsets[start], last = haystack.offsets[start + needle.length - 1];
        hits.push({ id: `${pageId}:${first}`, pageId, start: first, end: last + String.fromCodePoint(text.codePointAt(last)!).length });
        start += needle.length;
    }
    return hits;
}
export function highlightText(divs: HTMLElement[], runs: TextRun[], hits: SearchHit[], activeId?: string) {
    divs.forEach((div, index) => {
        const run = runs[index];
        if (!run)
            return;
        const fragment = document.createDocumentFragment();
        let position = 0;
        for (const hit of hits) {
            const start = Math.max(hit.start - run.start, 0), end = Math.min(hit.end - run.start, run.text.length);
            if (end <= start)
                continue;
            fragment.append(document.createTextNode(run.text.slice(position, start)));
            const mark = document.createElement('mark');
            mark.className = hit.id === activeId ? 'search-hit current-hit' : 'search-hit';
            mark.dataset.searchHit = hit.id;
            mark.textContent = run.text.slice(start, end);
            fragment.append(mark);
            position = end;
        }
        fragment.append(document.createTextNode(run.text.slice(position)));
        div.replaceChildren(fragment);
    });
}
