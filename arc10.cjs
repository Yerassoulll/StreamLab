'use strict';
const A=require('node:assert/strict'),{crc32}=require('node:zlib');
const cat=Buffer.concat,magic=Buffer.from('41724301','hex'),head=cat([magic,Buffer.from([0,0,6,7])]);
function le(v,n=4){let b=Buffer.alloc(n);b.writeUIntLE(v,0,n);return b}
function num(v){for(let n=1;n<=5;n++)if(v<2**(7*n))return le(v*2**n+2**(n-1)-1,n);throw Error('range')}
const str=s=>Buffer.from(s+'\0');
function desc(t,b,back){
 const x=cat([num(t),str('storing'),...(back===undefined?[]:[num(back)]),num(b.length),num(b.length),le(crc32(b))]);
 if(back!==undefined)return x;
 const y=cat([magic,x]);return cat([y,le(crc32(y))])
}
function pack(data,files){
 const folders=[...new Set(files.map(f=>f.name.split('/').slice(0,-1).join('/')))];
 const prefix=cat([head,desc(1,head)]);
 const dir=cat([num(1),num(files.length),str('srep+lolz'),num(data.length),num(data.length),num(folders.length),...folders.map(str),
 ...files.map(f=>str(f.name.split('/').at(-1))),...files.map(f=>num(folders.indexOf(f.name.split('/').slice(0,-1).join('/')))),...files.map(f=>num(f.size)),Buffer.alloc(files.length*5),...files.map(f=>le(f.crc))]);
 const tail=cat([dir,desc(3,dir)]);
 const footer=cat([num(2),desc(1,head,prefix.length+data.length+tail.length),desc(3,dir,tail.length),Buffer.alloc(4)]);
 return cat([prefix,data,tail,footer,desc(4,footer)])
}
function reader(b){
 let p=0;
 function take(n){A(n>=0&&p+n<=b.length);p+=n;return b.subarray(p-n,p)}
 function number(){let n=1;while(n<=5&&(b[p]&(1<<(n-1))))n++;A(n<=5);return Math.floor(take(n).readUIntLE(0,n)/2**n)}
 function string(){const end=b.indexOf(0,p);A(end>=p&&end-p<=255);return take(end-p+1).subarray(0,-1).toString()}
 return {take,number,string,end:()=>A.equal(p,b.length)}
}
function parse(b){
 const at=b.lastIndexOf(magic);A(at>=8&&b.length-at<=4096);
 const d=reader(b.subarray(at+4));A.equal(d.number(),4);A.equal(d.string(),'storing');
 const size=d.number();A(size<=1048576&&size===d.number()&&size<at);
 const pos=at-size,footer=b.subarray(pos,at);
 A.deepEqual(d.take(4),le(crc32(footer)));A.deepEqual(d.take(4),le(crc32(b.subarray(at,-4))));d.end();
 const f=reader(footer);A.equal(f.number(),2);
 function control(t){
  A.equal(f.number(),t);A.equal(f.string(),'storing');
  const start=pos-f.number(),n=f.number();A(start>=0&&n<=1048576&&n===f.number()&&start+n<=pos);
  const bytes=b.subarray(start,start+n);A.deepEqual(f.take(4),le(crc32(bytes)));
  const local=desc(t,bytes),end=start+n+local.length;
  A.deepEqual(b.subarray(start+n,end),local);return {start,end,bytes}
 }
 const h=control(1),dir=control(3);A.equal(h.start,0);A.deepEqual(h.bytes,head);A.equal(dir.end,pos);
 A.deepEqual(f.take(4),Buffer.alloc(4));f.end();
 const r=reader(dir.bytes);A.equal(r.number(),1);const count=r.number();A(count>0&&count<=4096);
 A.equal(r.string(),'srep+lolz');const offset=dir.start-r.number(),length=r.number();
 A(offset===h.end&&offset+length===dir.start);const nf=r.number();A(nf>0&&nf<=count);const folders=Array.from({length:nf},()=>r.string());
 const files=Array.from({length:count},()=>({name:r.string()}));
 for(const x of files){const id=r.number();A(id<nf);x.name=[folders[id],x.name].filter(Boolean).join('/')}
 for(const x of files)x.size=r.number();
 r.take(4*count);A.deepEqual(r.take(count),Buffer.alloc(count));
 for(const x of files)x.crc=r.take(4).readUInt32LE();r.end();
 return {offset,length,files}
}
module.exports={pack,parse};
