import { defineConfig } from 'vite';
import { readdirSync, readFileSync, writeFileSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
export default defineConfig(({command}) => {
    let base = process.env.APP_BASE_PATH || '/';
    return ({
    base,
    build: {
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (id.includes('pdfjs-dist'))
                        return 'pdf-viewer';
                    if (id.includes('pdf-lib') || id.includes('@pdf-lib'))
                        return 'pdf-editor';
                },
            },
        },
    },
    plugins: [{
            name: 'offline-bundle',
            configResolved(config) { base = config.base; },
            transformIndexHtml() {
                return [{tag:'meta',attrs:{name:'app-version',content:command==='build'?'__APP_VERSION__':'development'},injectTo:'head'}];
            },
            closeBundle() {
                for (const dir of ['cmaps', 'standard_fonts', 'wasm']) {
                    cpSync(`node_modules/pdfjs-dist/${dir}`, `dist/${dir}`, { recursive: true });
                }
                const list = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
                    .flatMap(file => file.isDirectory()
                    ? list(join(dir, file.name))
                    : [join(dir, file.name).replace(/^dist/, '')]);
                const files = list('dist').filter(file => !file.endsWith('sw.js')).sort();
                const template = readFileSync('scripts/service-worker.js', 'utf8');
                const hash = createHash('sha256');
                for (const file of files) { hash.update(file); hash.update(readFileSync(join('dist', file))); }
                hash.update(template);
                const version = `${JSON.parse(readFileSync('package.json','utf8')).version}-${hash.digest('hex').slice(0,12)}`;
                const html=readFileSync('dist/index.html','utf8').replace('__APP_VERSION__',version);
                writeFileSync('dist/index.html',html);
                const worker = template
                    .replaceAll('__APP_VERSION__',version)
                    .replace('__CACHE_NAME__', `pdf-workbench-${encodeURIComponent(base)}-${version}`)
                    .replace('__APP_BASE__', base)
                    .replace('__PRECACHE_FILES__', JSON.stringify(files.map(file => base + file.slice(1))));
                writeFileSync('dist/sw.js', worker);
            },
        }],
});
});
