import { zlibSync } from 'fflate';
function crc32(data: Uint8Array) { let crc = 0xffffffff; for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i++)
        crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
} return (crc ^ 0xffffffff) >>> 0; }
export function samplePng(width = 240, height = 140, alternate = false) {
    const encode = new TextEncoder();
    const chunk = (name: string, data: Uint8Array) => { const bytes = new Uint8Array(data.length + 12), view = new DataView(bytes.buffer); view.setUint32(0, data.length); bytes.set(encode.encode(name), 4); bytes.set(data, 8); view.setUint32(bytes.length - 4, crc32(bytes.subarray(4, -4))); return bytes; };
    const header = new Uint8Array(13), view = new DataView(header.buffer);
    view.setUint32(0, width);
    view.setUint32(4, height);
    header[8] = 8;
    header[9] = 6;
    const scan = new Uint8Array(height * (width * 4 + 1));
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const i = y * (width * 4 + 1) + 1 + x * 4;
            const circle = (x - width * .55) ** 2 + (y - height * .45) ** 2 < (height * .37) ** 2;
            const block = x < width * .36 && y > height * .5;
            const color = alternate ? [66, 112, 170] : circle ? [193, 211, 140] : block ? [219, 154, 95] : [29, 99, 84];
            scan.set([...color, 255], i);
        }
    const chunks = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', zlibSync(scan)), chunk('IEND', new Uint8Array())];
    const output = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0));
    let offset = 0;
    for (const c of chunks) {
        output.set(c, offset);
        offset += c.length;
    }
    return output;
}
