import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import {rememberPwaUpdate,startPwaUpdates,requestPwaUpdateCheck} from '../src/pwa';
let stop=()=>{};
function environment(version='v1'){
 const messages:any[]=[];
 const worker={postMessage:vi.fn(message=>messages.push(message))};
 const registration={active:worker,update:vi.fn().mockResolvedValue(undefined)};
 const workers=Object.assign(new EventTarget(),{controller:worker,register:vi.fn().mockResolvedValue(registration),ready:Promise.resolve(registration)});
 const win=Object.assign(new EventTarget(),{setInterval,clearInterval});
 const doc=Object.assign(new EventTarget(),{visibilityState:'visible',querySelector:()=>({content:version})});
 const nav={serviceWorker:workers,onLine:true};
 const values=new Map<string,string>();
 vi.stubGlobal('window',win);vi.stubGlobal('document',doc);vi.stubGlobal('navigator',nav);vi.stubGlobal('sessionStorage',{getItem:(k:string)=>values.get(k)||null,setItem:(k:string,v:string)=>values.set(k,v),removeItem:(k:string)=>values.delete(k)});
 return{workers,registration,win,doc,nav,messages,values};
}
beforeEach(()=>vi.useFakeTimers());afterEach(()=>{stop();vi.useRealTimers();vi.unstubAllGlobals();});
describe('Automatische PWA-Updates',()=>{
 it('prüft beim Start, aber nicht zeitgesteuert, und meldet seine laufende Version',async()=>{const e=environment();stop=startPwaUpdates(()=>{});await vi.advanceTimersByTimeAsync(0);expect(e.workers.register).toHaveBeenCalledWith('/sw.js',{updateViaCache:'none'});expect(e.registration.update).toHaveBeenCalledTimes(1);expect(e.messages).toContainEqual({type:'CLIENT_VERSION',version:'v1'});await vi.advanceTimersByTimeAsync(60*60*1000);expect(e.registration.update).toHaveBeenCalledTimes(1);});
 it('prüft erneut nur bei manuellem Trigger, nicht bei Fokus oder Wiederverbindung',async()=>{const e=environment();stop=startPwaUpdates(()=>{});await vi.advanceTimersByTimeAsync(0);e.win.dispatchEvent(new Event('focus'));e.win.dispatchEvent(new Event('online'));await vi.advanceTimersByTimeAsync(0);expect(e.registration.update).toHaveBeenCalledTimes(1);requestPwaUpdateCheck();await vi.advanceTimersByTimeAsync(0);expect(e.registration.update).toHaveBeenCalledTimes(2);e.nav.onLine=false;requestPwaUpdateCheck();await vi.advanceTimersByTimeAsync(0);expect(e.registration.update).toHaveBeenCalledTimes(2);});
 it('meldet eine vollständig installierte neue Version genau einmal und lädt nicht selbst neu',async()=>{const e=environment(),events:any[]=[];stop=startPwaUpdates(event=>events.push(event));await vi.advanceTimersByTimeAsync(0);const data={type:'PWA_STATUS',version:'v2',offlineReady:true};e.workers.dispatchEvent(new MessageEvent('message',{data}));e.workers.dispatchEvent(new MessageEvent('message',{data}));expect(events).toEqual([{type:'ready'},{type:'update',version:'v2'}]);});
 it('zeigt den Installationshinweis nach dem sicheren Neuladen und entfernt seine Listener',async()=>{const e=environment('v2'),events:any[]=[];rememberPwaUpdate('v2');stop=startPwaUpdates(event=>events.push(event));await vi.advanceTimersByTimeAsync(0);expect(events).toContainEqual({type:'updated'});expect(e.values.size).toBe(0);stop();const count=e.registration.update.mock.calls.length;requestPwaUpdateCheck();await vi.advanceTimersByTimeAsync(60*60*1000);expect(e.registration.update).toHaveBeenCalledTimes(count);});
});
