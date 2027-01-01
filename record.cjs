const fs=require('fs'),A=require('assert/strict'),path=require('path'),{spawnSync}=require('child_process');
function read(fd,p,n){const b=Buffer.alloc(n);A.equal(fs.readSync(fd,b,0,n,p),n);return b}
function record(fd,p,end){
 const word=i=>read(fd,i,4).readUInt32LE();
 const h=word(p);if(!h)return null;
 A(h<=4194304&&p+8+h<=end);
 const n=word(p+4+h);A(n<=83886080&&p+8+h+n<=end);
 return p+8+h+n
}
function decode(fd,p,q){
 const r=spawnSync(path.join(__dirname,'record.exe'),[],{input:Buffer.concat([read(fd,31,9),read(fd,p,q-p)]),maxBuffer:70*1048576,timeout:90000,windowsHide:true});
 if(r.error)throw r.error;A.equal(r.status,0,r.stderr.toString());return r.stdout
}
module.exports={read,record,decode}
