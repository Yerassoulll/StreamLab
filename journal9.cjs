'use strict';
const fs=require('fs'),A=require('assert/strict'),{sha,M}=require('./common.cjs');
const S=32*M;
function read(f,p,n){const b=Buffer.alloc(n);A.equal(fs.readSync(f,b,0,n,p),n);return b}
function write(f,p,b){A.equal(fs.writeSync(f,b,0,b.length,p),b.length)}
function encode(state,carry){
 const {pending,...small}=state;
 const meta=Buffer.from(JSON.stringify(small)),n=16+meta.length+carry.length+20*pending.length;A(n+32<=S);
 const b=Buffer.alloc(n+32);
 b.write('SL09');b.writeUInt32LE(meta.length,4);b.writeUInt32LE(carry.length,8);b.writeUInt32LE(pending.length,12);
 meta.copy(b,16);carry.copy(b,16+meta.length);let j=16+meta.length+carry.length;
 for(const a of pending){
 A(Number.isSafeInteger(a.from)&&Number.isSafeInteger(a.to)&&a.from>=0&&a.to>a.from&&a.len>0);
 b.writeBigUInt64LE(BigInt(a.from),j);b.writeBigUInt64LE(BigInt(a.to),j+8);b.writeUInt32LE(a.len,j+16);j+=20
 }
 Buffer.from(sha(b.subarray(0,n)),'hex').copy(b,n);return b
}
function latest(j){
 let best;
 for(let k=0;k<2;k++){
 const p=k*S,h=read(j,p,16);if(h.toString('ascii',0,4)!=='SL09')continue;
 const a=h.readUInt32LE(4),b=h.readUInt32LE(8),c=h.readUInt32LE(12),n=16+a+b+20*c;
 if(n+32>S)continue;
 const raw=read(j,p,n);if(sha(raw)!==read(j,p+n,32).toString('hex'))continue;
 const state=JSON.parse(raw.subarray(16,16+a));A.equal(state.seq%2,k);
 if(best&&best.seq>=state.seq)continue;
 const pending=[];
 for(let x=16+a+b;x<n;x+=20)pending.push({from:Number(raw.readBigUInt64LE(x)),to:Number(raw.readBigUInt64LE(x+8)),len:raw.readUInt32LE(x+16)});
 best={...state,pending,carry:raw.subarray(16+a,16+a+b)}
 }
 A(best,'no verified slot');return best
}
function save(j,state,carry,torn=false){
 const entry=encode(state,carry),at=(state.seq%2)*S;
 write(j,at,torn?entry.subarray(0,entry.length>>1):entry);fs.fsyncSync(j);
 if(!torn){A(read(j,at,entry.length).equals(entry));A.equal(latest(j).seq,state.seq)}
 return entry.length
}
module.exports={read,write,encode,save,latest,S};
