import { PDFDocument, PDFPage, StandardFonts, rgb, degrees, pushGraphicsState, popGraphicsState, concatTransformationMatrix } from 'pdf-lib';
import type { Annotation } from './model';
import { wrapText } from './annotations';
export function displayGeometry(page: PDFPage) {
    const box = page.getCropBox(), r = ((page.getRotation().angle % 360) + 360) % 360;
    const { x, y, width: w, height: h } = box;
    const matrices: Record<number, [number, number, number, number, number, number]> = { 0: [1,0,0,1,x,y], 90: [0,1,-1,0,x+w,y], 180: [-1,0,0,-1,x+w,y+h], 270: [0,-1,1,0,x,y+h] };
    return { width: r % 180 ? h : w, height: r % 180 ? w : h, matrix: matrices[r] || matrices[0] };
}
const color = (hex: string) => rgb(parseInt(hex.slice(1,3),16)/255, parseInt(hex.slice(3,5),16)/255, parseInt(hex.slice(5,7),16)/255);
export async function paintAnnotations(doc: PDFDocument, page: PDFPage, annotations: Annotation[]) {
    const g = displayGeometry(page);
    for (const a of annotations) {
        const x=a.x*g.width, y=(1-a.y-a.height)*g.height, w=a.width*g.width, h=a.height*g.height;
        const ink=color(a.color), thickness=a.strokeWidth*g.width/595.28, size=a.fontSize*g.width/595.28;
        page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...g.matrix));
        const angle=-(a.angle||0)*Math.PI/180, cos=Math.cos(angle), sin=Math.sin(angle), cx=x+w/2, cy=y+h/2;
        page.pushOperators(concatTransformationMatrix(cos,sin,-sin,cos,cx-cos*cx+sin*cy,cy-sin*cx-cos*cy));
        if (['text','note','stamp','watermark'].includes(a.kind) && a.text) {
            const font=await doc.embedFont(a.font==='mono' ? (a.bold?StandardFonts.CourierBold:StandardFonts.Courier) : a.font==='serif' ? (a.bold?StandardFonts.TimesRomanBold:StandardFonts.TimesRoman) : (a.bold||a.kind==='stamp'?StandardFonts.HelveticaBold:StandardFonts.Helvetica));
            let encoded=true; try {font.encodeText(a.text.replace(/[\r\n]/g,''));} catch {encoded=false;}
            if (!encoded && a.textRaster) { const image=await doc.embedPng(a.textRaster); page.drawImage(image,{x,y,width:w,height:h,opacity:a.opacity}); }
            else {
                if (!encoded) throw Error('Für diesen Text fehlt die Schriftvorschau. Bitte über die App exportieren.');
                const padding=a.kind==='stamp'?size/2:0;
                const lines=wrapText(a.text,w-padding*2,t=>font.widthOfTextAtSize(t,size));
                if(lines.length*size*1.25>h+.5) throw Error('Ein Textfeld ist zu klein. Bitte größer ziehen oder die Schrift verkleinern.');
                lines.forEach((line,i)=>page.drawText(line,{x:x+padding,y:y+h-size-i*size*1.25,size,font,color:ink,opacity:a.opacity}));
            }
        }
        if (a.kind==='stamp'||a.kind==='rectangle') page.drawRectangle({x,y,width:w,height:h,borderColor:ink,borderWidth:thickness,borderOpacity:a.opacity});
        if (a.kind==='highlight') page.drawRectangle({x,y,width:w,height:h,color:ink,opacity:a.opacity});
        if (a.kind==='ellipse') page.drawEllipse({x:x+w/2,y:y+h/2,xScale:w/2,yScale:h/2,borderColor:ink,borderWidth:thickness,borderOpacity:a.opacity});
        if (a.kind==='image'&&a.image) {const image=await doc.embedPng(a.image);page.drawImage(image,{x,y,width:w,height:h,opacity:a.opacity});}
        if (['line','arrow','draw'].includes(a.kind)) {
            const points=a.points||[{x:0,y:0},{x:1,y:1}];
            for(let i=1;i<points.length;i++) page.drawLine({start:{x:x+points[i-1].x*w,y:y+h-points[i-1].y*h},end:{x:x+points[i].x*w,y:y+h-points[i].y*h},thickness,color:ink,opacity:a.opacity});
            if(a.kind==='arrow'&&points.length>1){const end=points.at(-1)!,start=points.at(-2)!,theta=Math.atan2(-(end.y-start.y)*h,(end.x-start.x)*w),length=10*g.width/595.28;for(const sign of [-1,1])page.drawLine({start:{x:x+end.x*w,y:y+h-end.y*h},end:{x:x+end.x*w-length*Math.cos(theta+sign*.5),y:y+h-end.y*h-length*Math.sin(theta+sign*.5)},thickness,color:ink,opacity:a.opacity});}
        }
        page.pushOperators(popGraphicsState());
    }
}
