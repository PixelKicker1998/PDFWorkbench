import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { Annotation } from './model';
import { uid } from './model';
import { annotationLines, fontFamily, modeLabels } from './annotations';
import type { EditMode } from './annotations';
export function AnnotationLayer({ annotations, width, height, mode, defaults, selected, onSelect, onChange, onCreate }: {
    annotations:Annotation[];width:number;height:number;mode?:EditMode;defaults:Partial<Annotation>;selected?:string;
    onSelect?:(id:string)=>void;onChange?:(annotations:Annotation[],label:string)=>void;onCreate?:()=>void;
}) {
    const [draft,setDraft]=useState<Annotation|null>(null);
    const gesture=useRef<{id:number;start:{x:number;y:number};original?:Annotation;resize?:boolean;points:{x:number;y:number}[]}|null>(null);
    const point=(e:PointerEvent<SVGSVGElement>)=>{const b=e.currentTarget.getBoundingClientRect();return{x:Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),y:Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))};};
    const finish=(e:PointerEvent<SVGSVGElement>,cancel=false)=>{const g=gesture.current;if(!g||g.id!==e.pointerId)return;gesture.current=null;if(!cancel&&draft){const next=g.original?annotations.map(a=>a.id===draft.id?draft:a):[...annotations,draft];onChange?.(next,g.original?'Objekt verändert':`${modeLabels[draft.kind]} eingefügt`);onSelect?.(draft.id);if(!g.original)onCreate?.();}setDraft(null);if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);};
    const rendered=draft?(gesture.current?.original?annotations.map(a=>a.id===draft.id?draft:a):[...annotations,draft]):annotations;
    return <div className={`annotation-host ${mode?'editing':''}`}>
      <svg className="annotation-layer" style={{pointerEvents:mode?'auto':'none',touchAction:mode?'none':'auto'}} viewBox={`0 0 ${width} ${height}`} aria-label={mode?`${modeLabels[mode]} auf der Seite`:undefined}
       onPointerDown={e=>{if(e.button!==0||!mode||gesture.current)return;e.stopPropagation();const start=point(e),target=e.target as Element,id=target.closest('[data-object]')?.getAttribute('data-object'),original=mode==='select'?annotations.find(a=>a.id===id):undefined;
        if(original){onSelect?.(original.id);gesture.current={id:e.pointerId,start,original,resize:target.hasAttribute('data-resize'),points:[]};setDraft(original);}
        else if(mode!=='select'&&mode!=='watermark'&&mode!=='note') {const a:Annotation={id:uid(),kind:mode,x:start.x,y:start.y,width:Math.min(.3,1-start.x),height:Math.min(.1,1-start.y),color:'#173f34',opacity:1,strokeWidth:2,fontSize:18,text:mode==='text'?'Dein Text':mode==='stamp'?'GEPRÜFT':undefined,...defaults};if(!['text','stamp','note','watermark'].includes(mode))a.text=undefined;if(mode!=='image')a.image=undefined;if(mode!=='image'){a.width=Math.min(.3,1-start.x);a.height=Math.min(.1,1-start.y);}if(mode==='image'){a.width=Math.min(a.width,1-start.x);a.height=Math.min(a.height,1-start.y);if(!a.image)return;}if(mode==='highlight'){a.color='#f5cb42';a.opacity=.3;}gesture.current={id:e.pointerId,start,points:[start]};setDraft(a);}
        else onSelect?.('');
        if(gesture.current)e.currentTarget.setPointerCapture(e.pointerId);
       }}
       onPointerMove={e=>{const g=gesture.current;if(!g||g.id!==e.pointerId||!draft)return;const p=point(e);if(g.original){const a=g.original;setDraft(g.resize?{...a,width:Math.max(.02,Math.min(1-a.x,p.x-a.x)),height:Math.max(.02,Math.min(1-a.y,p.y-a.y))}:{...a,x:Math.max(0,Math.min(1-a.width,a.x+p.x-g.start.x)),y:Math.max(0,Math.min(1-a.height,a.y+p.y-g.start.y))});}
        else if(!['text','stamp','image'].includes(draft.kind)){const points=draft.kind==='draw'?[...g.points,p]:[g.start,p];g.points=points;const xs=points.map(v=>v.x),ys=points.map(v=>v.y),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(.002,Math.max(...xs)-x),h=Math.max(.002,Math.max(...ys)-y);setDraft({...draft,x,y,width:w,height:h,points:points.map(v=>({x:(v.x-x)/w,y:(v.y-y)/h}))});}
       }} onPointerUp={e=>finish(e)} onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>{if(gesture.current)finish(e,true);}}>
      {rendered.map(a=>{const x=a.x*width,y=a.y*height,w=a.width*width,h=a.height*height,stroke=a.strokeWidth*width/595.28;const points=(a.points||[{x:0,y:0},{x:1,y:1}]).map(p=>`${x+p.x*w},${y+p.y*h}`).join(' ');const text=['text','note','stamp','watermark'].includes(a.kind)?annotationLines(a,width,height):undefined;
       return <g key={a.id} data-object={a.id} transform={`rotate(${a.angle||0} ${x+w/2} ${y+h/2})`} style={{cursor:mode?'move':undefined}}>
        <rect x={x} y={y} width={w} height={h} fill="transparent"/>
        <g opacity={a.opacity} fill={a.color} stroke={a.color} strokeWidth={stroke}>
         {a.kind==='image'&&a.image&&<image href={a.image} x={x} y={y} width={w} height={h} preserveAspectRatio="none"/>}
         {['rectangle','stamp'].includes(a.kind)&&<rect x={x} y={y} width={w} height={h} fill="none"/>}
         {a.kind==='highlight'&&<rect x={x} y={y} width={w} height={h} stroke="none"/>}
         {a.kind==='ellipse'&&<ellipse cx={x+w/2} cy={y+h/2} rx={w/2} ry={h/2} fill="none"/>}
         {['draw','line','arrow'].includes(a.kind)&&<polyline points={points} fill="none" strokeLinecap="round" strokeLinejoin="round"/>}
         {a.kind==='arrow'&&(()=>{const ps=a.points||[{x:0,y:0},{x:1,y:1}],end=ps.at(-1)!,start=ps.at(-2)!,angle=Math.atan2((end.y-start.y)*h,(end.x-start.x)*w),length=10*width/595.28,ex=x+end.x*w,ey=y+end.y*h;return <polyline points={`${ex-length*Math.cos(angle-.5)},${ey-length*Math.sin(angle-.5)} ${ex},${ey} ${ex-length*Math.cos(angle+.5)},${ey-length*Math.sin(angle+.5)}`} fill="none"/>;})()}
         {text&&(a.kind!=='note'||!onChange)&&<text x={x+(a.kind==='stamp'?text.size/2:0)} y={y+text.size*.85} fontFamily={fontFamily(a)} fontWeight={a.bold||a.kind==='stamp'?700:400} fontSize={text.size} stroke="none">{text.lines.map((line,i)=><tspan key={i} x={x+(a.kind==='stamp'?text.size/2:0)} dy={i?text.lineHeight:0}>{line||' '}</tspan>)}</text>}
        </g>
        {mode&&a.id===selected&&<><rect className="object-selection" x={x-2} y={y-2} width={w+4} height={h+4} fill="none" stroke="#1688ba" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeDasharray="4 2"/><rect data-resize="true" x={x+w-5} y={y+h-5} width="10" height="10" fill="white" stroke="#1688ba" strokeWidth="1.5" style={{cursor:'nwse-resize'}}/></>}
       </g>;
      })}</svg>
      {annotations.filter(a=>a.kind==='note'&&onChange).map(a=><NoteEditor key={a.id} annotation={a} inserting={!!mode&&mode!=='select'} width={width} height={height} onCommit={text=>onChange?.(annotations.map(item=>item.id===a.id?{...item,text}:item),'Notizen bearbeitet')}/>) }
    </div>;
}
function NoteEditor({annotation:a,width,height,inserting,onCommit}:{annotation:Annotation;width:number;height:number;inserting:boolean;onCommit:(text:string)=>void}){
    const [value,setValue]=useState(a.text||'');
    const previous=useRef(a.text);if(previous.current!==a.text){previous.current=a.text;if(value!==a.text)setValue(a.text||'');}
    return <textarea className="page-note-editor" aria-label={a.label||'Notizen zur Folie'} placeholder="Kommentar schreiben …" value={value} onChange={e=>setValue(e.target.value)} onBlur={()=>{if(value!==(a.text||''))onCommit(value);}} onPointerDown={e=>e.stopPropagation()} style={{pointerEvents:inserting?'none':'auto',left:`${a.x*100}%`,top:`${a.y*100}%`,width:`${a.width*100}%`,height:`${a.height*100}%`,fontSize:a.fontSize*width/595.28,lineHeight:1.25,color:a.color,fontFamily:fontFamily(a),fontWeight:a.bold?'bold':'normal',transform:`rotate(${a.angle||0}deg)`,transformOrigin:'center'}}/>
}
