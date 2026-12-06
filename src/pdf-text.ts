import type { PDFPageProxy } from 'pdfjs-dist';
import type { TextContent } from 'pdfjs-dist/types/src/display/api';

/** PDF.js 5 uses async stream iteration, which is missing in some Safari versions. */
export async function readPageText(page: Pick<PDFPageProxy, 'isPureXfa' | 'getTextContent' | 'streamTextContent'>): Promise<TextContent> {
    if (page.isPureXfa)
        return page.getTextContent();
    const reader = page.streamTextContent().getReader();
    const content: TextContent = { items: [], styles: Object.create(null), lang: null };
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done)
                return content;
            const chunk = value as TextContent;
            content.lang ??= chunk.lang;
            Object.assign(content.styles, chunk.styles);
            for (const item of chunk.items)
                content.items.push(item);
        }
    }
    finally {
        reader.releaseLock();
    }
}
