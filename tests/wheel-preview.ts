// Development-only harness: exercise the real wheel listeners without browser API injection.
await import('../src/main');
const panel=document.createElement('div');
panel.style.cssText='position:fixed;bottom:8px;left:8px;z-index:9999;background:white;color:#173f34;padding:8px;border:1px solid #173f34;font:12px Arial;max-width:90vw';
const output=document.createElement('output');output.setAttribute('aria-label','Mausrad-Testergebnis');
for(const [label,ctrlKey,metaKey,deltaY] of [['Strg-Mausrad vergrößern',true,false,-100],['Cmd-Mausrad verkleinern',false,true,100],['Normales Mausrad',false,false,100]] as const){
 const button=document.createElement('button');button.textContent=label;button.onclick=()=>{
  const container=document.querySelector<HTMLElement>('.layout-dialog[open] .layout-preview-pages')||document.querySelector<HTMLElement>('.stage');
  const page=container?.querySelector<HTMLElement>('.pdf-page');if(!page)return;
  const bounds=page.getBoundingClientRect(),before=bounds.width;
  const event=new WheelEvent('wheel',{bubbles:true,cancelable:true,ctrlKey,metaKey,deltaY,clientX:bounds.left+Math.min(bounds.width/2,120),clientY:Math.max(bounds.top+20,container!.getBoundingClientRect().top+30)});
  page.dispatchEvent(event);
  output.textContent='Warte auf Darstellung …';
  requestAnimationFrame(()=>requestAnimationFrame(()=>{output.textContent=JSON.stringify({before,after:page.getBoundingClientRect().width,prevented:event.defaultPrevented,target:container?.className});}));
 };panel.append(button);
}
panel.append(output);document.body.append(panel);
const observer=new MutationObserver(()=>{const parent=document.querySelector('dialog[open]')||document.body;if(panel.parentElement!==parent)parent.append(panel);});observer.observe(document.body,{childList:true,subtree:true});
export {};
