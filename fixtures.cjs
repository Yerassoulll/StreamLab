'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {crc32} = require('node:zlib');
const {pack} = require('./arc10.cjs');
const assert = require('node:assert/strict');
const M = 1024*1024;
const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'StreamLab-'));
console.log(root);
for (const count of [8,9]) {
  const parts = [Buffer.from('17183526535245500304200000020000','hex'), Buffer.alloc(32)];
  const raw = [];
  for (let i=0;i<count;i++) {
    const data = Buffer.alloc(8*M,i+1);
    if (i===5) require("node:crypto").randomFillSync(data,0,1024*1024);
    if (i===2) data.fill(1,0,1024);
    const h = Buffer.alloc(i===0?44:28);
    h.writeUInt32LE(data.length-(i===2?1024:0));
    h.writeUInt32LE(data.length,4);
    if (i===0) {
      h.writeUInt32LE(16,8);
      h.writeUInt32LE(16*M,32);
      h.writeUInt32LE(512,40);
    }
    parts.push(h,data.subarray(i===2?1024:0));
    raw.push(data);
  }
  const r = spawnSync(process.argv[2],['a','-1','--threads=2','--block-size=64M','--dict=64M',
    '--lmode=1','--ldmf=off','-o','-','-'],{input:Buffer.concat(parts),maxBuffer:128*M,windowsHide:true});
  if (r.error) throw r.error;
  assert.equal(r.status,0,r.stderr.toString());
  const all = Buffer.concat(raw);
  const files = [];
  let start=0;
  for(const [name,end] of [['test/α.bin',17],['empty.txt',17],['nested/data.bin',20*M+19],['last.bin',all.length]]) {
    const data = all.subarray(start,end);
    files.push({name,size:data.length,crc:crc32(data)});
    const dest=path.join(root,'ref'+count,name);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,data);
    start=end;
  }
  const write=(name,entries)=>fs.writeFileSync(path.join(root,name+'.arc'),pack(r.stdout,entries));
  write('sample'+count,files);
  if (count===8) {
    write('bad-crc',files.map(x=>({...x,crc:1})));
    write('unsafe',[{name:'../escape',size:all.length,crc:0}]);
  }
}
