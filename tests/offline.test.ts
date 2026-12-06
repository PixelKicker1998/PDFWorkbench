import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const origin='https://workbench.example';
function harness({windows=[],installFailure=false,network=false,base='/'}:{base?:string;windows?:any[];installFailure?:boolean;network?:boolean}={}) {
 const prefix=`pdf-workbench-${encodeURIComponent(base)}-`,current=prefix+'test',old=prefix+'old';
 const handlers:Record<string,(e:any)=>void>={},deleted:string[]=[],precached:Request[]=[];
 const stores=new Map<string,Map<string,Response>>();
 const key=(request:any)=>new URL(typeof request==='string'?request:request.url,origin).href;
 const seed=(name:string,entries:Record<string,string>)=>stores.set(name,new Map(Object.entries(entries).map(([url,value])=>[key(url),new Response(value)])));
 seed(current,{[base+'index.html']:'offline app',[base+'worker.js']:'local worker'});
 seed(old,{[base+'old-worker.js']:'previous worker'});seed('other-app',{'/other':'other'});
 const caches={
  open:async(name:string)=>{if(!stores.has(name))stores.set(name,new Map());const entries=stores.get(name)!;return{
   match:async(request:any)=>entries.get(key(request))?.clone(),
   put:async(request:any,response:Response)=>{entries.set(key(request),response.clone());},
   keys:async()=>[...entries.keys()].map(url=>new Request(url)),
   delete:async(request:any)=>entries.delete(key(request)),
   addAll:async(requests:Request[])=>{precached.push(...requests);if(installFailure){entries.set(key('/partial'),new Response('partial'));throw Error('cache failed');}for(const request of requests)entries.set(key(request),new Response('installed'));}
  };},
  keys:async()=>[...stores.keys()],delete:async(name:string)=>{deleted.push(name);return stores.delete(name);}
 };
 let skipped=0,claimed=0,networkCalls=0;
 const self={location:{origin},addEventListener:(type:string,handler:(e:any)=>void)=>handlers[type]=handler,skipWaiting:async()=>{skipped++;},clients:{claim:async()=>{claimed++;},matchAll:async()=>windows}};
 class LocalRequest extends Request{constructor(url:any,options?:RequestInit){super(typeof url==='string'?new URL(url,origin):url,options);}}
 runInNewContext(readFileSync('scripts/service-worker.js','utf8').replaceAll('__APP_VERSION__','test').replace('__CACHE_NAME__',current).replace('__APP_BASE__',base).replace('__PRECACHE_FILES__',JSON.stringify([base+'index.html',base+'worker.js'])),{self,URL,Request:LocalRequest,Response,caches,fetch:async()=>{networkCalls++;if(network)return new Response('newer network content');throw Error('offline');}});
 const dispatch=async(type:string,event:any={})=>{let waiting:Promise<any>=Promise.resolve();handlers[type]({...event,waitUntil:(promise:Promise<any>)=>waiting=promise});await waiting;};
 const fetch=async(path:string,mode='same-origin',clientId='')=>{let response:Promise<Response>|undefined;handlers.fetch({clientId,request:{method:'GET',mode,url:new URL(path,origin).href},respondWith:(promise:Promise<Response>)=>response=promise});return response;};
 return{dispatch,fetch,deleted,precached,stores,current,old,counts:()=>({skipped,claimed,networkCalls})};
}
describe('PWA-Installation und Offline-Routing',()=>{
 it('funktioniert im GitHub-Pages-Unterordner und hält andere Apps getrennt',async()=>{const h=harness({base:'/PDFWorkbench/'});await h.dispatch('install');expect(h.precached.map(r=>new URL(r.url).pathname)).toEqual(['/PDFWorkbench/index.html','/PDFWorkbench/worker.js']);expect(await(await h.fetch('/PDFWorkbench/?page=1','navigate'))!.text()).toBe('installed');expect(await(await h.fetch('/PDFWorkbench/worker.js'))!.text()).toBe('installed');expect(await h.fetch('/another-app/','navigate')).toBeUndefined();h.stores.set('pdf-workbench-%2Fother%2F-test',new Map());await h.dispatch('activate');expect(h.stores.has('pdf-workbench-%2Fother%2F-test')).toBe(true);});
 it('lädt alle App-Dateien ohne alten HTTP-Cache und aktiviert erst nach vollständiger Installation',async()=>{const h=harness();await h.dispatch('install');expect(h.precached.map(r=>new URL(r.url).pathname)).toEqual(['/index.html','/worker.js']);expect(h.precached.every(r=>r.cache==='reload')).toBe(true);expect(h.counts().skipped).toBe(1);});
 it('verwirft eine unvollständige Installation und lässt die alte Version bestehen',async()=>{const h=harness({installFailure:true});await expect(h.dispatch('install')).rejects.toThrow('cache failed');expect(h.stores.has(h.current)).toBe(false);expect(h.stores.has(h.old)).toBe(true);expect(h.counts().skipped).toBe(0);});
 it('liefert offline den Einstieg einschließlich URLs mit Parametern',async()=>{const h=harness();expect(await(await h.fetch('/?view=pages','navigate'))!.text()).toBe('offline app');});
 it('mischt auch online kein neues Netzwerk-HTML mit alten App-Dateien',async()=>{const h=harness({network:true});expect(await(await h.fetch('/','navigate'))!.text()).toBe('offline app');expect(h.counts().networkCalls).toBe(0);});
 it('liefert gecachte Worker ohne Netzwerk und behält alte Worker für laufende Sitzungen',async()=>{const h=harness();expect(await(await h.fetch('/worker.js'))!.text()).toBe('local worker');expect(await(await h.fetch('/old-worker.js'))!.text()).toBe('previous worker');expect(h.counts().networkCalls).toBe(0);});
 it('entfernt nur unbenötigte eigene Versionscaches',async()=>{const h=harness();await h.dispatch('activate');expect(h.deleted).toEqual([h.old]);expect(h.stores.has('other-app')).toBe(true);expect(h.counts().claimed).toBe(1);});
 it('behält unbekannte alte Sitzungen und informiert alle Fenster über die fertige Version',async()=>{const messages:any[]=[];const h=harness({windows:[{id:'tab',postMessage:(data:any)=>messages.push(data)}]});await h.dispatch('activate');expect(h.stores.has(h.old)).toBe(true);expect(messages).toContainEqual({type:'PWA_STATUS',version:'test',offlineReady:true});});
 it('hält die Version offener Tabs fest und räumt erst nach deren Wechsel auf',async()=>{const client={id:'tab',postMessage:()=>{}},h=harness({windows:[client]});await h.dispatch('message',{source:client,data:{type:'CLIENT_VERSION',version:'old'}});expect(h.stores.has(h.old)).toBe(true);expect(await(await h.fetch('/old-worker.js','same-origin','tab'))!.text()).toBe('previous worker');await h.dispatch('message',{source:client,data:{type:'CLIENT_VERSION',version:'test'}});expect(h.stores.has(h.old)).toBe(false);});
 it('speichert beliebige Online-Dokumente nicht im App-Cache',async()=>{const h=harness({network:true});expect(await(await h.fetch('/private.pdf'))!.text()).toBe('newer network content');expect([...h.stores.values()].some(entries=>entries.has(new URL('/private.pdf',origin).href))).toBe(false);});
});
