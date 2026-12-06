import { PDFDocument, PDFPage, degrees, rgb, pushGraphicsState, popGraphicsState } from 'pdf-lib';
import type { Annotation } from './model';
export type LayoutOptions = { mode: 'booklet' | 'notes'; paper: 'A4' | 'A3'; orientation: 'portrait' | 'landscape'; margin: number; gap: number; binding: 'left' | 'right'; signature: number; sides: 'both' | 'front' | 'back'; rotateBack: boolean; fold: boolean; slides: number; slideWidth: number; ruled: boolean };
export const defaultLayout: LayoutOptions = { mode:'booklet',paper:'A4',orientation:'portrait',margin:10,gap:8,binding:'left',signature:0,sides:'both',rotateBack:false,fold:true,slides:2,slideWidth:55,ruled:true };
export function bookletOrder(count:number, signature=0, binding:'left'|'right'='left') {
    if(count<1||!Number.isInteger(count)) throw Error('Das Dokument enthält keine Seiten.');
    if(signature && (!Number.isInteger(signature)||signature%4!==0||signature<4)) throw Error('Eine Lage muss ein Vielfaches von vier Seiten umfassen.');
    const result:{pages:(number|null)[];back:boolean}[]=[];
    for(let start=0;start<count;start+=signature||count){const length=Math.min(signature||count,count-start),padded=Math.ceil(length/4)*4;for(let sheet=0;sheet<padded/4;sheet++){for(const [back,pair] of [[false,[padded-1-sheet*2,sheet*2]],[true,[sheet*2+1,padded-2-sheet*2]]] as const){const pages=pair.map(n=>n<length?start+n:null);result.push({pages:binding==='right'?pages.reverse():pages,back});}}}
    return result;
}
export function notesPlan(count:number, options:LayoutOptions, comments:string[] = []) {
    const [short,long]=options.paper==='A3'?[841.89,1190.55]:[595.28,841.89];
    const [width,height]=options.orientation==='landscape'?[long,short]:[short,long], m=options.margin*72/25.4, gap=options.gap*72/25.4;
    const rowHeight=(height-2*m-gap*(options.slides-1))/options.slides, slideWidth=(width-2*m-gap)*options.slideWidth/100;
    const sheets:{source:number;x:number;y:number;width:number;height:number;note:Annotation}[][]=[];
    for(let i=0;i<count;i++){const sheet=Math.floor(i/options.slides),row=i%options.slides,top=m+row*(rowHeight+gap),x=m+slideWidth+gap; (sheets[sheet]??=[]).push({source:i,x:m,y:height-top-rowHeight,width:slideWidth,height:rowHeight,note:{id:`note-${i}`,kind:'note',x:x/width,y:top/height,width:(width-m-x)/width,height:rowHeight/height,text:comments[i]||'',label:`Kommentar zu Folie ${i+1}`,color:'#22352e',opacity:1,strokeWidth:1,fontSize:12*595.28/width}});}
    return {width,height,sheets};
}
function place(page:PDFPage,embedded:import('pdf-lib').PDFEmbeddedPage,rotation:number,box:{x:number;y:number;width:number;height:number}) {
    const r=((rotation%360)+360)%360, w=r%180?embedded.height:embedded.width,h=r%180?embedded.width:embedded.height,scale=Math.min(box.width/w,box.height/h);
    const width=w*scale,height=h*scale,x=box.x+(box.width-width)/2,y=box.y+(box.height-height)/2;
    page.drawPage(embedded,{x:x+(r===180||r===270?width:0),y:y+(r===90||r===180?height:0),width:embedded.width*scale,height:embedded.height*scale,rotate:degrees(-r)});
}
export async function transformLayout(bytes:Uint8Array, options:LayoutOptions) {
    if(!Number.isFinite(options.margin)||options.margin<0||options.margin>30||!Number.isFinite(options.gap)||options.gap<0||options.gap>30) throw Error('Rand und Abstand müssen zwischen 0 und 30 mm liegen.');
    if(![1,2,3].includes(options.slides)||options.slideWidth<30||options.slideWidth>70) throw Error('Ungültige Notizaufteilung.');
    const source=await PDFDocument.load(bytes),output=await PDFDocument.create();
    const pages=source.getPages(), embedded=await Promise.all(pages.map(page=>{if(!page.node.Contents())page.pushOperators(pushGraphicsState(),popGraphicsState());const b=page.getCropBox();return output.embedPage(page,{left:b.x,bottom:b.y,right:b.x+b.width,top:b.y+b.height});}));
    if(options.mode==='booklet'){
        const [width,height]=options.paper==='A3'?[1190.55,841.89]:[841.89,595.28],margin=options.margin*72/25.4,gap=options.gap*72/25.4,cell=(width-2*margin-gap)/2;
        for(const sheet of bookletOrder(pages.length,options.signature,options.binding)){
            if(options.sides==='front'&&sheet.back||options.sides==='back'&&!sheet.back)continue;
            const page=output.addPage([width,height]);
            sheet.pages.forEach((index,side)=>{if(index!==null)place(page,embedded[index],pages[index].getRotation().angle,{x:margin+side*(cell+gap),y:margin,width:cell,height:height-2*margin});});
            if(options.fold)page.drawLine({start:{x:width/2,y:3},end:{x:width/2,y:Math.max(3,margin-3)},color:rgb(.5,.5,.5),thickness:.5});
            if(sheet.back&&options.rotateBack)page.setRotation(degrees(180));
        }
    }else{
        const plan=notesPlan(pages.length,options);
        for(const sheet of plan.sheets){const page=output.addPage([plan.width,plan.height]);for(const item of sheet){place(page,embedded[item.source],pages[item.source].getRotation().angle,item);if(options.ruled){const note=item.note;for(let y=(1-note.y)*plan.height-18;y>(1-note.y-note.height)*plan.height;y-=18)page.drawLine({start:{x:note.x*plan.width,y},end:{x:(note.x+note.width)*plan.width,y},color:rgb(.83,.86,.84),thickness:.4});}}}
    }
    return output.save();
}
