import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
describe('PWA-Installationsicons',()=>{
 it('liefert echte Rastericons in den angekündigten Größen sowie ein Maskable-Icon',()=>{const manifest=JSON.parse(readFileSync('public/manifest.webmanifest','utf8'));expect(manifest.id).toBe('./');expect(manifest.scope).toBe('./');expect(manifest.display).toBe('standalone');expect(manifest.icons.some((icon:any)=>icon.purpose==='maskable')).toBe(true);for(const icon of manifest.icons){const data=readFileSync(`public/${icon.src}`);expect(data.subarray(1,4).toString()).toBe('PNG');const [w,h]=icon.sizes.split('x').map(Number);expect(data.readUInt32BE(16)).toBe(w);expect(data.readUInt32BE(20)).toBe(h);}});
 it('bindet das Apple-Homescreen-Icon ein',()=>{const html=readFileSync('index.html','utf8');expect(html).toContain('rel="apple-touch-icon"');const data=readFileSync('public/icons/apple-touch-icon.png');expect(data.readUInt32BE(16)).toBe(180);expect(data.readUInt32BE(20)).toBe(180);});
});
