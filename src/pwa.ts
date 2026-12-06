export type PwaEvent = { type: 'ready' } | { type: 'update'; version: string } | { type: 'updated' } | { type: 'error' };
const UPDATE_NOTICE_KEY = 'pwa-updated-version';

export function rememberPwaUpdate(version: string) {
    try { sessionStorage.setItem(UPDATE_NOTICE_KEY, version); } catch { /* Reloading still works when storage is disabled. */ }
}
export function requestPwaUpdateCheck() { window.dispatchEvent(new Event('pwa-check-update')); }
export function startPwaUpdates(onEvent: (event: PwaEvent) => void) {
    if (!('serviceWorker' in navigator)) return () => {};
    const workers = navigator.serviceWorker;
    const version = document.querySelector<HTMLMetaElement>('meta[name="app-version"]')?.content;
    let registration: ServiceWorkerRegistration | undefined, disposed = false, checking = false, ready = false, announced = '';
    try {
        if (version && sessionStorage.getItem(UPDATE_NOTICE_KEY) === version) {
            sessionStorage.removeItem(UPDATE_NOTICE_KEY); onEvent({ type: 'updated' });
        }
    } catch { /* A notification must not prevent startup. */ }
    const identify = () => {
        const worker = workers.controller || registration?.active;
        if (worker) worker.postMessage(version ? { type: 'CLIENT_VERSION', version } : { type: 'GET_VERSION' });
    };
    const message = (event: MessageEvent) => {
        const data = event.data;
        if (disposed || data?.type !== 'PWA_STATUS' || !data.offlineReady || typeof data.version !== 'string') return;
        if (!ready) { ready = true; onEvent({ type: 'ready' }); }
        if (version && data.version !== version && data.version !== announced) {
            announced = data.version; onEvent({ type: 'update', version: data.version });
        }
    };
    const check = async () => {
        if (!registration || disposed || checking || !navigator.onLine) return;
        checking = true;
        try { await registration.update(); } catch { /* Offline/server failures leave the installed version intact. */ }
        finally { checking = false; }
    };
    const manual = () => void check();
    const controlled = () => identify();
    workers.addEventListener('message', message);
    workers.addEventListener('controllerchange', controlled);
    window.addEventListener('pwa-check-update', manual);
    identify();
    const base = import.meta.env.BASE_URL;
    if(typeof workers.getRegistration==='function')void workers.getRegistration(base).then(existing=>{if(!disposed&&existing){registration=existing;identify();}}).catch(()=>{});
    void workers.register(`${base}sw.js`, { updateViaCache: 'none' }).then(async registered => {
        if (disposed) return;
        registration = registered;
        identify();
        void check();
        await workers.ready;
        if (!disposed) identify();
    }).catch(() => { if (!disposed && !ready) onEvent({ type: 'error' }); });
    return () => {
        disposed = true;
        workers.removeEventListener('message', message);
        workers.removeEventListener('controllerchange', controlled);
        window.removeEventListener('pwa-check-update', manual);
    };
}
