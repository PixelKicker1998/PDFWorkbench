import {describe,expect,it} from 'vitest';
import {wheelZoomValue} from './wheel-zoom';
const event={ctrlKey:false,metaKey:false,deltaY:-100,deltaMode:0};
describe('Lokales Mausrad-Zoomen',()=>{
 it('lässt normales Scrollen unverändert',()=>{expect(wheelZoomValue(1,event,.05,2)).toBeNull();});
 it('vergrößert und verkleinert mit Strg oder Cmd',()=>{
  const enlarged=wheelZoomValue(1,{...event,ctrlKey:true},.05,2)!;
  expect(enlarged).toBeGreaterThan(1);
  expect(wheelZoomValue(enlarged,{...event,metaKey:true,deltaY:100},.05,2)).toBeCloseTo(1);
 });
 it('berücksichtigt Zeilen- und Seiten-Mausräder und begrenzt den Zoom',()=>{
  expect(wheelZoomValue(1,{...event,ctrlKey:true,deltaY:-1000,deltaMode:1},.05,1.1)).toBe(1.1);
  expect(wheelZoomValue(.05,{...event,metaKey:true,deltaY:3,deltaMode:2},.05,2)).toBe(.05);
  expect(wheelZoomValue(320,{...event,ctrlKey:true},120,1200)).toBeGreaterThan(320);
  expect(wheelZoomValue(1,{...event,ctrlKey:true,deltaY:0},.05,2)).toBeNull();
 });
});
