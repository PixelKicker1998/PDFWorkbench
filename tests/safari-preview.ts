// Development-only browser fixture. Exercise the real app with Safari's missing API.
Object.defineProperty(ReadableStream.prototype, Symbol.asyncIterator, {
    value: undefined, configurable: true, writable: true,
});

if (new URLSearchParams(location.search).has('text-error')) {
    const { pdfjs } = await import('../src/engine');
    pdfjs.TextLayer.prototype.render = async () => { throw Error('Absichtlich defekte Textebene im Regressionstest'); };
}

await import('../src/main');
export {};
