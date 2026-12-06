// Isolated test server: simulate an unreachable origin and a second deployment.
import {defineConfig} from 'vite';
import {readFileSync} from 'node:fs';
export default defineConfig({preview:{host:'127.0.0.1',port:4174,strictPort:true},plugins:[{
 name:'pwa-network-test',configurePreviewServer(server){server.middlewares.use((req,res,next)=>{
  let state={offline:false,revision:1};try{state=JSON.parse(readFileSync('test-results/pwa-server-state.json','utf8'));}catch{}
  if(state.offline){res.destroy();return;}
  const path=new URL(req.url||'/','http://127.0.0.1:4174').pathname;
  if(state.revision>1&&(path==='/sw.js'||path==='/'||path==='/index.html')){
   const html=readFileSync('dist/index.html','utf8'),version=html.match(/name="app-version" content="([^"]+)"/)?.[1];
   if(version){const text=path==='/sw.js'?readFileSync('dist/sw.js','utf8'):html;res.setHeader('Content-Type',path==='/sw.js'?'text/javascript':'text/html');res.setHeader('Cache-Control','no-store');res.end(text.replaceAll(version,`${version}-test${state.revision}`));return;}
  }
  next();
 });}
}]});
