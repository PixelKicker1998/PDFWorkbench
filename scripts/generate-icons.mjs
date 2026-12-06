// Rasterize the existing vector mark for PWA, maskable and Apple installations.
import {createRequire} from 'node:module';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
const require=createRequire(import.meta.resolve('pdfjs-dist/package.json'));
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const source=readFileSync('public/icon.svg','utf8');
mkdirSync('public/icons',{recursive:true});
for(const [name,size,fullBleed] of [['icon-192.png',192,false],['icon-512.png',512,false],['icon-maskable-512.png',512,true],['apple-touch-icon.png',180,true],['favicon-32.png',32,false]]){
 const shape=fullBleed?source.replace('rx="40"','rx="0"'):source;
 const svg=shape.replace('<svg ',`<svg width="${size}" height="${size}" `);
 const image=await loadImage(Buffer.from(svg));const canvas=createCanvas(size,size);canvas.getContext('2d').drawImage(image,0,0,size,size);
 writeFileSync(`public/icons/${name}`,canvas.toBuffer('image/png'));
}
