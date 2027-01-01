'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {inspectArchive} = require('./ui/archive.js');
const {layout,tree} = require('./tree11.cjs');
const {checkHeader} = require('./compat13.cjs');
const {read,record} = require('./record.cjs');
const {processFrames} = require('./engine13.cjs');
const {sha,M} = require('./common.cjs');

async function inspect(input) {
  const len = fs.fstatSync(input).size;
  const source = {size:len, slice:(a,b)=>({arrayBuffer:()=>read(input,a,b-a)})};
  const meta = await inspectArchive(source,true);
  const files = meta.files.map(x=>[x.size,x.crc,x.name]);
  layout(path.resolve('preview'),files);
  const size = files.reduce((sum,x)=>sum+x[0],0);
  const header = checkHeader(read(input,31,9).toString('hex'));
  const end = 31+meta.packed;
  const frames = [];
  let p=42;
  while (p+4<end) {
    const q=record(input,p,end);
    if (!q) break;
    assert(frames.length<10000);
    frames.push([p,q]);
    p=q;
  }
  assert(frames.length && end>p && end-p<=4096 && read(input,p,end-p).every(x=>!x),'Invalid record trailer');
  return {len,size,files,frames,header};
}
async function extract(source, destination, progress=()=>{}) {
  const input = fs.openSync(source,'r');
  let out, stage;
  try {
    const info = await inspect(input);
    const parent = fs.realpathSync.native(destination);
    const disk = fs.statfsSync(parent);
    assert(info.size+info.files.length*4096+16*M <= disk.bavail*disk.bsize,'Insufficient disk space');
    stage = fs.mkdtempSync(path.join(parent,'StreamLab-'));
    const root = path.join(stage,'unpacked');
    fs.mkdirSync(root);
    out = tree(stage,info.files);
    for (const frame of info.frames) {
      frame.push(sha(read(input,frame[0],frame[1]-frame[0])));
    }
    processFrames({info,input,out,safe:true,progress,hash:createHash('sha256'),
      state:{seq:0,pos:0,used:0,i:0,crc:0,pending:[],carry:Buffer.alloc(0)}});
    out.close();
    out=null;
    return root;
  } catch (error) {
    if (stage) error.message += ' Incomplete output in ' + stage;
    throw error;
  } finally {
    fs.closeSync(input);
    out?.close();
  }
}
module.exports={inspect,extract};
if (require.main===module) {
  extract(process.argv[2],process.argv[3],(bytes,total)=>console.log(JSON.stringify({bytes,total})))
    .then(folder=>console.log(JSON.stringify({folder})))
    .catch(e=>{console.error(e.message);process.exitCode=1});
}
