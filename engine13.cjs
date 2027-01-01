'use strict';
const fs=require('fs'),path=require('path'),A=require('assert/strict'),{crc32}=require('zlib'),{spawnSync}=require('child_process'),crypto=require('crypto');
const {sha,M,put}=require('./common.cjs'),{parse}=require('./arc10.cjs'),{read,write,save,latest,S}=require('./journal9.cjs');
const work=path.resolve(__dirname,'./work'),expected='026a9c580169f6cbea30cf1315a167b8cd3fd4780bf5ffc30e284b89779a0af2',output='6e95170355ded2310e378c016250bed8ded30710257774495b8c14ac85823ccf';
function sparse(fd,n){
 const r=spawnSync(path.join(__dirname,'sparse9.exe'),[String(n),String(fs.fstatSync(fd).size)],{stdio:[fd,'pipe','pipe'],encoding:'utf8',windowsHide:true});
 if(r.error)throw r.error;A.equal(r.status,0,r.stderr);A(/^\d+$/.test(r.stdout.trim()));return +r.stdout
}

const {checkHeader,directories}=require('./compat13.cjs');
const {tree}=require('./tree11.cjs');
function validateDir(dir){
 A(path.dirname(dir)===work&&/^stage9-[a-zA-Z0-9_-]{6}$/.test(path.basename(dir)));
 A.equal(fs.realpathSync.native(dir),dir)
}
const names=['working.arc','state.log'];
function open(dir,name,flags){
 const f=path.join(dir,name),st=fs.lstatSync(f,{bigint:true});A(st.isFile()&&st.nlink===1n);
 const fd=fs.openSync(f,flags);A.equal(fs.fstatSync(fd,{bigint:true}).ino,st.ino);return fd
}
function id(fd){const s=fs.fstatSync(fd,{bigint:true});return s.dev+'-'+s.ino}
// Direct mode is confined to a dedicated workspace. No copies or renames.
function prepare(dir,name,catalog,bundle){
 A(path.dirname(bundle)===work&&/^merge11-[a-zA-Z0-9_-]{6}$/.test(path.basename(bundle)));
 validateDir(dir);
 const f=open(dir,names[0],'r'),len=fs.fstatSync(f).size;
 let files,size,packed;
 if(name==='fixture'){
 A.equal(len,21076042);const b=read(f,0,len);A.equal(sha(b),expected);
 const m=parse(b);files=m.files.map(x=>[x.size,x.crc,x.name]);size=256*M;packed=m.length
 }else{
 A(catalog&&catalog.sha256&&catalog.length===len);
 const h=crypto.createHash('sha256');
 for(let k=0;k<len;k+=8*M)h.update(read(f,k,Math.min(8*M,len-k)));
 A.equal(h.digest('hex'),catalog.sha256);({files,size,packed}=catalog);
 }
 A.equal(files.reduce((sum,x)=>sum+x[0],0),size);
 const end=31+packed;A(end<=len&&len-end<16*M);
 const header=read(f,31,9).toString('hex');checkHeader(header);
 const frames=[];let p=42;
 while(p+4<end){
 const q=require('./record.cjs').record(f,p,end);A(q&&frames.length<10000);
 frames.push([p,q,sha(read(f,p,q-p))]);p=q
 }
 A(p<end&&read(f,p,end-p).every(x=>!x));
 const dirs=catalog.dirs||[];directories(path.join(bundle,'unpacked'),files,dirs,true);
 const out=tree(bundle,files),j=fs.openSync(path.join(dir,names[1]),'wx+');
 const info={bundle,dirs,expectedHash:catalog.digest,name,header,len,frames,filesHash:sha(Buffer.from(JSON.stringify(files))),size,files,keys:out.keys,ids:[f,j].map(id)};
 const raw=Buffer.from(JSON.stringify(info)),manifest=fs.openSync(path.join(dir,'manifest.json'),'wx');
 write(manifest,0,raw);fs.fsyncSync(manifest);fs.closeSync(manifest);
 write(j,0,Buffer.alloc(S*2));out.close();
 save(j,{seq:0,p:42,pos:0,pending:[],i:0,crc:0,used:0,digest:sha(Buffer.alloc(0)),pin:sha(raw)},Buffer.alloc(0));
 for(const x of [f,j])fs.closeSync(x)
}
function resume(dir,cut=''){
 validateDir(dir);
 const raw=fs.readFileSync(path.join(dir,'manifest.json')),info=JSON.parse(raw);
 const {name,len,frames,size,files}=info,header=Buffer.from(info.header,'hex');
 A.equal(info.filesHash,sha(Buffer.from(JSON.stringify(files))));
 const [input,journal]=names.map(n=>open(dir,n,'r+'));
 let out;
 try{
 A.deepEqual([input,journal].map(id),info.ids);A.equal(fs.fstatSync(input).size,len);
 let {seq,p,pos,pending,i,crc,used,carry,digest,pin}=latest(journal);
 A.equal(pin,sha(raw));A.equal(p,seq===frames.length?len:frames[seq][0]);
 checkHeader(info.header);directories(path.join(info.bundle,'unpacked'),files,info.dirs,true);
 out=tree(info.bundle,files,info.keys);
 const hash=crypto.createHash('sha256');
 for(let a=0;a<pos;a+=8*M){const b=Buffer.alloc(Math.min(8*M,pos-a));out.copy(a,b,0,b.length);hash.update(b)}
 A.equal(hash.copy().digest('hex'),digest);
 function crash(s){if(cut===s)process.kill(process.pid,'SIGKILL')}
 const release=()=>sparse(input,p===len?len:Math.floor(p/65536)*65536);
 console.log(JSON.stringify({resume:seq,pos,initial:release()}));
 processFrames({info,input,out,hash,journal,cut,crash,release:offset=>{p=offset;return release()},state:{seq,p,pos,pending,i,crc,used,carry,digest,pin}});
 }finally{out?.close();for(const f of [input,journal])fs.closeSync(f)}
}
function processFrames({info,input,out,hash,journal,cut,crash,release,state,safe=false,crcOnly=false,progress}){
 const {len,frames,size,files}=info,header=Buffer.from(info.header,'hex');
 let {seq,p,pos,pending,i,crc,used,carry,digest,pin}=state;
 let written=pos;
 const store={copy:(a,d,k,n)=>{A(a+n<=written);out.copy(a,d,k,n)},append:b=>{out.append(written,b);written+=b.length;hash.update(b)}};
 function verify(b){
 let k=0;
 while(k<b.length||files[i]?.[0]===0){
 A(i<files.length,'Unexpected output beyond directory');
 const [length,expected]=files[i],n=Math.min(length-used,b.length-k);
 store.append(b.subarray(k,k+n));crc=crc32(b.subarray(k,k+n),crc);k+=n;used+=n;
 if(used===length){A.equal(crc,expected,'FreeArc CRC '+i);i++;used=crc=0}
 }
 }
 function block(b,n,t){
 const dst=Buffer.alloc(n),endPos=pos+n;A(endPos<=size);
 let src=0;
 for(let j=28;j<28+t;j+=16){
 src+=b.readUInt32LE(j);
 const from=pos+src,to=from+Number(b.readBigUInt64LE(j+4)),len=b.readUInt32LE(j+12)+512;
 A(src+len<=n&&to>from&&to+len<=size);
 A(pending.length<500000,'Too many references');pending.push({from,to,len})
 }
 pending.sort((x,y)=>x.to-y.to);
 let k=0,l=28+t,count=0;
 for(const a of pending){
 if(a.to>=endPos)break;
 const start=a.to-pos,gap=start-k;
 A(gap>=0&&l+gap<=b.length&&start+a.len<=n);
 b.copy(dst,k,l,l+gap);l+=gap;k=start;
 if(a.from<pos)store.copy(a.from,dst,k,a.len);else if(a.data)a.data.copy(dst,k);
 else{
 let left=a.len;
 while(left){const d=Math.min(k-(a.from-pos),left);A(d>0);dst.copy(dst,k,a.from-pos,a.from-pos+d);k+=d;left-=d}
 }
 k=start+a.len;count++
 }
 A.equal(b.length-l,n-k);b.copy(dst,k,l);
 pending=pending.slice(count);

 verify(dst);pos=endPos
 }

 while(seq<frames.length){
 const [a,q,check]=frames[seq],frame=read(input,a,q-a);A.equal(sha(frame),check);
 const payload=Buffer.concat([header,frame]);
 let r;
 for(let attempt=0;attempt<2;attempt++){
   r=spawnSync(path.join(__dirname,'record.exe'),[],{input:payload,maxBuffer:70*M,windowsHide:true,timeout:300000});
   if(r.error?.code!=='ETIMEDOUT'||attempt===1)break;
   console.warn('Decoder timeout, retrying uncommitted record',seq+1);
 }
 if(r.error)throw r.error;A.equal(r.status,0,r.stderr.toString());
 const buf=Buffer.concat([carry,r.stdout]);let j=0;
 if(!seq){A.equal(buf.subarray(0,16).toString('hex'),'17183526535245500304200000020000');j=48}
 const last=seq+1===frames.length;
 while(j+8<=buf.length){
 const l=buf.readUInt32LE(j),s=buf.readUInt32LE(j+4);
 if(!l&&!s){A(last);j=buf.length;break}
 if(j+28>buf.length)break;
 const t=buf.readUInt32LE(j+8),next=j+28+t+l;
 A(s>0&&s<=8*M&&l<=s&&t<=8*M&&t%16===0);
 if(next>buf.length)break;
 block(buf.subarray(j,next),s,t);j=next
 }
 carry=Buffer.from(buf.subarray(j));A.equal(pos,written);out.flush();
 seq++;p=last?len:q;digest=hash.copy().digest('hex');
 if(last){A(pos===size&&!pending.length&&!carry.length&&i===files.length);if(!safe && !crcOnly)A.equal(digest,info.expectedHash)}
 if(safe){progress(pos,size);continue}
 crash('flushed'+seq);
 const torn=cut==='torn'+seq;
 const bytes=save(journal,{seq,p,pos,pending,i,crc,used,digest,pin},carry,torn);
 crash('torn'+seq);crash('saved'+seq);
 const allocated=release(p,digest);
 if(progress)progress({seq,bytes:pos,total:size,allocated});
 else console.log(JSON.stringify({seq,pos,allocated,bytes,slot:seq%2}));
 crash('released'+seq)
 }
 A.equal(pos,size);A.equal(i,files.length);
}
module.exports={processFrames,prepare,resume,sparse,expected,output,work};
