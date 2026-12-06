import type { Annotation } from './model';
export type EditMode = 'select' | Annotation['kind'];
export const modeLabels: Record<EditMode, string> = { select: 'Objekte auswählen', text: 'Textfeld', note: 'Notizen', watermark: 'Wasserzeichen', stamp: 'Stempel', draw: 'Freihand', rectangle: 'Rechteck', ellipse: 'Ellipse', line: 'Linie', arrow: 'Pfeil', highlight: 'Markierung', image: 'Bild einfügen' };
export const fontFamily = (a: Annotation) => a.font === 'serif' ? 'Times New Roman, serif' : a.font === 'mono' ? 'Courier New, monospace' : 'Arial, sans-serif';
export function wrapText(text: string, width: number, measure: (text: string) => number) {
    const lines: string[] = [];
    for (const paragraph of text.replace(/\r/g, '').split('\n')) {
        let line = '';
        for (const char of paragraph) {
            if (line && measure(line + char) > width) { const split = line.lastIndexOf(' '); if (split > 0) { lines.push(line.slice(0, split)); line = line.slice(split + 1); } else { lines.push(line); line = ''; } }
            line += char;
        }
        lines.push(line);
    }
    return lines;
}
export function annotationLines(a: Annotation, width: number, height: number) {
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!;
    const size = a.fontSize * width / 595.28;
    ctx.font = `${a.bold || a.kind === 'stamp' ? 'bold ' : ''}${size}px ${fontFamily(a)}`;
    const lines = wrapText(a.text || '', Math.max(1, a.width * width - (a.kind === 'stamp' ? size : 0)), t => ctx.measureText(t).width);
    return { lines, size, lineHeight: size * 1.25, overflow: lines.length * size * 1.25 > a.height * height + .5 };
}
export function drawAnnotations(ctx: CanvasRenderingContext2D, annotations: Annotation[], width: number, height: number) {
    for (const a of annotations) {
        const x = a.x * width, y = a.y * height, w = a.width * width, h = a.height * height;
        ctx.save(); ctx.globalAlpha = a.opacity; ctx.strokeStyle = ctx.fillStyle = a.color; ctx.lineWidth = a.strokeWidth * width / 595.28; ctx.lineCap = ctx.lineJoin = 'round';
        ctx.translate(x + w / 2, y + h / 2); ctx.rotate((a.angle || 0) * Math.PI / 180); ctx.translate(-w / 2, -h / 2);
        if (['text', 'note', 'stamp', 'watermark'].includes(a.kind)) {
            const { lines, size, lineHeight } = annotationLines(a, width, height);
            ctx.font = `${a.bold || a.kind === 'stamp' ? 'bold ' : ''}${size}px ${fontFamily(a)}`;
            ctx.textBaseline = 'top';
            lines.forEach((line, i) => ctx.fillText(line, a.kind === 'stamp' ? size / 2 : 0, i * lineHeight));
            if (a.kind === 'stamp') ctx.strokeRect(0, 0, w, h);
        } else if (a.kind === 'rectangle') ctx.strokeRect(0, 0, w, h);
        else if (a.kind === 'highlight') ctx.fillRect(0, 0, w, h);
        else if (a.kind === 'ellipse') { ctx.beginPath(); ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.stroke(); }
        else if (a.kind === 'draw' || a.kind === 'line' || a.kind === 'arrow') {
            const points = a.points || [{ x: 0, y: 0 }, { x: 1, y: 1 }];
            ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p.x * w, p.y * h) : ctx.moveTo(p.x * w, p.y * h)); ctx.stroke();
            if (a.kind === 'arrow') { const end = points.at(-1)!, start = points.at(-2)!; const angle = Math.atan2((end.y - start.y) * h, (end.x - start.x) * w), length = 10 * width / 595.28; ctx.beginPath(); ctx.moveTo(end.x * w - length * Math.cos(angle - .5), end.y * h - length * Math.sin(angle - .5)); ctx.lineTo(end.x * w, end.y * h); ctx.lineTo(end.x * w - length * Math.cos(angle + .5), end.y * h - length * Math.sin(angle + .5)); ctx.stroke(); }
        }
        ctx.restore();
    }
}
export async function annotationTextRaster(a: Annotation, width = 1190.56, height = 1683.78) {
    const { overflow } = annotationLines(a, width, height);
    if (overflow && a.text?.trim()) throw Error('Ein Textfeld enthält mehr Text, als hineinpasst. Bitte das Feld vergrößern oder die Schrift verkleinern.');
    const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.ceil(a.width * width)); canvas.height = Math.max(1, Math.ceil(a.height * height));
    drawAnnotations(canvas.getContext('2d')!, [{ ...a, x: 0, y: 0, angle: 0, opacity: 1, bold:a.bold||a.kind==='stamp', kind: 'text', width: canvas.width / width, height: canvas.height / height }], width, height);
    return canvas.toDataURL('image/png');
}

export async function paintCanvasAnnotations(ctx:CanvasRenderingContext2D,annotations:Annotation[],width:number,height:number){
    for(const a of annotations){
        if(a.kind!=='image'||!a.image){drawAnnotations(ctx,[a],width,height);continue;}
        const image=new Image();image.src=a.image;await image.decode();const w=a.width*width,h=a.height*height;
        ctx.save();ctx.globalAlpha=a.opacity;ctx.translate((a.x+a.width/2)*width,(a.y+a.height/2)*height);ctx.rotate((a.angle||0)*Math.PI/180);ctx.drawImage(image,-w/2,-h/2,w,h);ctx.restore();
    }
}
