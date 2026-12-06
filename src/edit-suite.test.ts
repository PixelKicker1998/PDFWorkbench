import { describe,it,expect } from 'vitest';
import { PDFDocument,degrees,PDFName,PDFNumber } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildPdf } from './pdf';
import { bookletOrder,defaultLayout,notesPlan,transformLayout } from './layout';
import { displayGeometry } from './annotations-pdf';
import { readPageText } from './pdf-text';
import { samplePng } from './demoImage';
import { edit,undo,redo,rotateReference,cropReference } from './model';
import type { Annotation,WorkDoc } from './model';
const text:Annotation={id:'text',kind:'text',x:.1,y:.1,width:.7,height:.3,text:'Eigener Text äöü',color:'#173f34',opacity:1,strokeWidth:2,fontSize:18};
async function source(){const pdf=await PDFDocument.create();for(let i=0;i<5;i++){const p=pdf.addPage([300+i*10,450]);if(i===1)p.setRotation(degrees(90));}return{id:'source',bytes:await pdf.save()};}
async function extracted(bytes:Uint8Array){const pdf=await getDocument({data:bytes.slice(),standardFontDataUrl:new URL('../node_modules/pdfjs-dist/standard_fonts/',import.meta.url).pathname}).promise;try{return await Promise.all(Array.from({length:pdf.numPages},(_,i)=>pdf.getPage(i+1).then(readPageText).then(c=>c.items.filter(item=>'str'in item).map(item=>'str'in item?item.str:'').join(' '))));}finally{await pdf.destroy();}}
describe('Edit-Suite und Layouts',()=>{
 it('bettet eigenen Text in gedrehte und zugeschnittene Seiten ein',async()=>{const input=await source();const bytes=await buildPdf([input],[{id:'p',source:input.id,index:1,rotation:90,crop:5,annotations:[text,{...text,id:'stamp',kind:'stamp',text:'GEPRÜFT',y:.5}]}]);expect((await extracted(bytes))[0]).toContain('Eigener Text äöü');expect((await extracted(bytes))[0]).toContain('GEPRÜFT');const result=await PDFDocument.load(bytes);expect(result.getPage(0).getRotation().angle).toBe(180);expect(result.getPage(0).getCropBox().width).toBeLessThan(310);});
 it('exportiert Freihand, Formen, Pfeile, Markierungen und Bilder als echte Seiteninhalte',async()=>{const input=await source();const annotations:Annotation[]=['draw','rectangle','ellipse','line','arrow','highlight'].map((kind,i)=>({...text,id:`a${i}`,kind:kind as Annotation['kind'],text:undefined,x:.1,y:.1+i*.1,width:.4,height:.06,points:[{x:0,y:0},{x:1,y:1}]}));annotations.push({...text,id:'image',kind:'image',text:undefined,image:'data:image/png;base64,'+btoa(String.fromCharCode(...samplePng()))});const bytes=await buildPdf([input],[{id:'p',source:input.id,index:0,rotation:0,annotations}]);const result=await PDFDocument.load(bytes);expect(result.getPageCount()).toBe(1);const contents=result.getPage(0).node.Contents();expect(contents).toBeDefined();expect(result.getPage(0).node.Resources()?.lookup(PDFName.of('XObject'))).toBeDefined();});
 it('nimmt Objektänderungen vollständig mit Undo und Redo zurück',()=>{const doc:WorkDoc={id:'d',name:'test.pdf',sources:[],pages:[{id:'p',source:'',index:0,rotation:0,blank:true}],past:[],future:[],revision:0,savedRevision:0,size:0};const changed=edit(doc,[{...doc.pages[0],annotations:[text]}],'Text eingefügt');expect(undo(changed).pages[0].annotations).toBeUndefined();expect(redo(undo(changed)).pages[0].annotations).toEqual([text]);});
 it('dreht eigene Elemente mit der Seite und erhält sie beim Zuschneiden',()=>{const page={id:'p',source:'',index:0,rotation:0,displaySize:{width:300,height:500},annotations:[text]};const rotated=rotateReference(page,90),a=rotated.annotations![0];expect(a.angle).toBe(90);expect(a.x+a.width/2).toBeCloseTo(1-text.y-text.height/2);expect(a.y+a.height/2).toBeCloseTo(text.x+text.width/2);const restored=rotateReference(rotated,270);expect(restored.annotations![0].x).toBeCloseTo(text.x);expect(restored.annotations![0].y).toBeCloseTo(text.y);expect(restored.annotations![0].width).toBeCloseTo(text.width);expect(restored.annotations![0].fontSize).toBeCloseTo(text.fontSize);const cropped=cropReference(page,5);const margin=5*72/25.4;expect(cropped.annotations![0].x*(300-2*margin)+margin).toBeCloseTo(text.x*300);});
 it('ordnet acht Seiten korrekt für den Broschürendruck an',()=>{expect(bookletOrder(8).map(s=>s.pages)).toEqual([[7,0],[1,6],[5,2],[3,4]]);expect(bookletOrder(8,0,'right')[0].pages).toEqual([0,7]);});
 it('füllt nur unvollständige Lagen auf und erhält jede Originalseite genau einmal',()=>{const order=bookletOrder(9,8);const actual=order.flatMap(s=>s.pages).filter(n=>n!==null);expect(actual.slice().sort((a,b)=>a!-b!)).toEqual([0,1,2,3,4,5,6,7,8]);expect(order.flatMap(s=>s.pages).filter(n=>n===null)).toHaveLength(3);expect(()=>bookletOrder(8,6)).toThrow();});
 it('erstellt druckbare Bögen mit richtigen Abmessungen, Seitenzahl und Rückseitendrehung',async()=>{const input=await source(),bytes=await transformLayout(input.bytes,{...defaultLayout,rotateBack:true});const doc=await PDFDocument.load(bytes);expect(doc.getPageCount()).toBe(4);expect(doc.getPage(0).getWidth()).toBeCloseTo(841.89);expect(doc.getPage(1).getRotation().angle).toBe(180);const fronts=await PDFDocument.load(await transformLayout(input.bytes,{...defaultLayout,sides:'front'}));expect(fronts.getPageCount()).toBe(2);});
 it('erstellt Folien links und speichert direkt beschreibbare Notizfelder rechts',async()=>{const input=await source(),options={...defaultLayout,mode:'notes' as const,slides:2};const plan=notesPlan(5,options);expect(plan.sheets).toHaveLength(3);expect(plan.sheets[2]).toHaveLength(1);for(const row of plan.sheets.flat()){expect(row.note.x).toBeGreaterThan(.5);expect(row.note.x+row.note.width).toBeLessThan(1);expect(row.note.y+row.note.height).toBeLessThan(1);}const doc=await PDFDocument.load(await transformLayout(input.bytes,options));expect(doc.getPageCount()).toBe(3);expect(doc.getPage(0).getHeight()).toBeCloseTo(841.89);});
 it('ordnet Bildschirmkoordinaten bei allen Rotationen der richtigen PDF-Seite zu',async()=>{const pdf=await PDFDocument.create();const p=pdf.addPage([300,500]);p.setCropBox(10,20,280,460);for(const rotation of [0,90,180,270]){p.setRotation(degrees(rotation));const g=displayGeometry(p);expect(g.width).toBe(rotation%180?460:280);expect(g.height).toBe(rotation%180?280:460);const [a,b,c,d,e,f]=g.matrix;const corners=[[0,0],[g.width,0],[0,g.height],[g.width,g.height]].map(([x,y])=>[a*x+c*y+e,b*x+d*y+f]);expect(Math.min(...corners.map(v=>v[0]))).toBe(10);expect(Math.max(...corners.map(v=>v[0]))).toBe(290);expect(Math.min(...corners.map(v=>v[1]))).toBe(20);expect(Math.max(...corners.map(v=>v[1]))).toBe(480);}});
});


describe('Notizlayout mit Ausrichtung und Folienkommentaren',()=>{
 it('bietet Hochformat und Querformat mit je einem eigenen Kommentar pro Folie',async()=>{
  const input=await source(), comments=['Kommentar eins','Kommentar zwei','Kommentar drei','Kommentar vier','Kommentar fünf'];
  for(const orientation of ['portrait','landscape'] as const){
   const options={...defaultLayout,mode:'notes' as const,orientation,slides:3};
   const plan=notesPlan(5,options,comments);
   expect(plan.sheets.flat().map(item=>item.note.text)).toEqual(comments);
   expect(plan.sheets.flat().map(item=>item.note.label)).toEqual(comments.map((_,i)=>`Kommentar zu Folie ${i+1}`));
   expect(plan.width>plan.height).toBe(orientation==='landscape');
   const transformed=await transformLayout(input.bytes,options);
   const output=await PDFDocument.load(transformed);
   expect(output.getPageCount()).toBe(2);
   expect(output.getPage(0).getWidth()).toBeCloseTo(plan.width);
   expect(output.getPage(0).getHeight()).toBeCloseTo(plan.height);
   const withComments=await buildPdf([{id:'notes',bytes:transformed}],plan.sheets.map((sheet,index)=>({id:`output-${index}`,source:'notes',index,rotation:0,annotations:sheet.map(item=>item.note)})));
   const text=(await extracted(withComments)).join(' ');expect(text).toContain('Kommentar eins');expect(text).toContain('Kommentar fünf');
   for(const item of plan.sheets.flat()){expect(item.note.width).toBeGreaterThan(0);expect(item.note.height).toBeGreaterThan(0);expect(item.note.y+item.note.height).toBeLessThan(1);}
  }
 });
});
