'use strict';
// Read only the prefix and tail. The compressed payload stays on disk.
function check(ok) {
  if (!ok) throw Error('Unsupported or damaged FreeArc directory. Expected one srep+lolz block.');
}
function cursor(bytes) {
  let p = 0;
  function take(n) {
    check(n >= 0 && p + n <= bytes.length);
    p += n;
    return bytes.subarray(p - n, p);
  }
  function int(n) {
    return take(n).reduceRight((v, x) => v * 256 + x, 0);
  }
  function number() {
    let n = 1;
    while (n <= 5 && (bytes[p] & (1 << (n - 1)))) n++;
    check(n <= 5);
    return Math.floor(int(n) / 2 ** n);
  }
  function string() {
    const end = bytes.indexOf(0, p);
    check(end >= p && end - p <= 255);
    return new TextDecoder('utf-8', {fatal:true}).decode(take(end - p + 1).subarray(0,-1));
  }
  return {take, int, number, string, done: () => check(p === bytes.length)};
}
function crc(data) {
  let c = -1;
  for (const byte of data) {
    c ^= byte;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0);
  }
  return (~c) >>> 0;
}
async function inspectArchive(file, details = false) {
  const read = async (start, end) => new Uint8Array(await file.slice(start, end).arrayBuffer());
  const start = Math.max(0, file.size - 4096);
  const tail = await read(start, file.size);
  let i = tail.length - 4;
  while (i >= 0 && !(tail[i] === 65 && tail[i+1] === 114 && tail[i+2] === 67 && tail[i+3] === 1)) i--;
  check(i >= 0);
  const desc = cursor(tail.subarray(i+4));
  check(desc.number() === 4 && desc.string() === 'storing');
  const size = desc.number(), pos = start + i - size;
  check(size <= 1048576 && size === desc.number() && pos > 0);
  const footer = await read(pos, start+i);
  check(crc(footer) === desc.int(4) && crc(tail.subarray(i,-4)) === desc.int(4));
  desc.done();
  const f = cursor(footer);
  check(f.number() === 2);
  async function control(type) {
    check(f.number() === type && f.string() === 'storing');
    const offset = pos - f.number(), length = f.number();
    check(offset >= 0 && length <= 1048576 && f.number() === length && offset + length <= pos);
    const data = await read(offset, offset + length);
    check(crc(data) === f.int(4));
    return {offset, data};
  }
  const header = await control(1);
  check(header.offset === 0 && header.data.join() === '65,114,67,1,0,0,6,7');
  const dir = await control(3);
  check(f.int(4) === 0);
  f.done();
  const r = cursor(dir.data);
  check(r.number() === 1);
  const count = r.number();
  check(count > 0 && count <= 4096 && r.string() === 'srep+lolz');
  const packed = r.number();
  check(packed === r.number() && dir.offset - packed === 31);
  const n = r.number();
  check(n > 0 && n <= count);
  const folders = Array.from({length:n}, r.string);
  const files = Array.from({length:count}, () => ({name:r.string()}));
  for (const item of files) {
    const id = r.number();
    check(id < n);
    item.name = [folders[id], item.name].filter(Boolean).join('/');
  }
  for (const item of files) item.size = r.number();
  r.take(4*count);
  check(r.take(count).every(x => !x));
  for (const item of files) {
    const sum = r.int(4);
    if (details) item.crc = sum;
  }
  r.done();
  if (details) return {files, packed};
  return files;
}
if (typeof module !== 'undefined') module.exports = {inspectArchive};
