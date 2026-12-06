import { buildPdf } from './pdf';
import { transformLayout } from './layout';
import { replaceImageObject } from './image-pdf';
self.onmessage = async (e) => {
    try {
        const bytes = await (e.data.kind === 'replace-image' ? replaceImageObject(e.data.bytes, e.data.reference, e.data.replacement, e.data.mime) : e.data.kind === 'layout' ? transformLayout(await buildPdf(e.data.sources, e.data.pages), e.data.options) : buildPdf(e.data.sources, e.data.pages));
        self.postMessage({ bytes }, { transfer: [bytes.buffer] });
    }
    catch (error) {
        self.postMessage({ error: error instanceof Error ? error.message : 'PDF-Verarbeitung fehlgeschlagen.' });
    }
};
