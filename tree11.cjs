'use strict';
const fs=require('fs'),path=require('path'),A=require('assert/strict');
function layout(root,files){
 const seen=new Set(),dirs=new Set();let pos=0;
 return files.map(([length,crc,name])=>{
 A(Number.isSafeInteger(length)&&length>=0);
 const parts=name.replaceAll('\\','/').split('/');
 for(const p of parts)A(/^[\p{L}\p{N}_ .()+-]+$/u.test(p)&&!/[. ]$/.test(p)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])($|[. ])/i.test(p));
 const file=path.join(root,...parts),key=file.toLowerCase();
 A(file.startsWith(root+path.sep)&&!seen.has(key)&&!dirs.has(key));seen.add(key);
 for(let d=path.dirname(file);d!==root;d=path.dirname(d)){A(!seen.has(d.toLowerCase()));dirs.add(d.toLowerCase())}
 const start=pos;pos+=length;return {file,start,end:pos}
 })
}
function tree(dir,files,ids){
 const root=path.join(dir,'unpacked'),entries=layout(root,files),dirty=new Set();
 A(fs.lstatSync(root).isDirectory());
 A.equal(fs.realpathSync.native(root),root);
 const handles=[],keys=[];
 for(const {file,start,end} of entries){
 const d=path.dirname(file);
 if(!ids)fs.mkdirSync(d,{recursive:true});
 A.equal(fs.realpathSync.native(d),d);
 if(ids){const st=fs.lstatSync(file);A(st.isFile()&&st.nlink===1&&st.size<=end-start)}
 const fd=fs.openSync(file,ids?'r+':'wx+'),s=fs.fstatSync(fd,{bigint:true});
 A(s.nlink===1n);keys.push(s.dev+'-'+s.ino);handles.push(fd);
 if(!ids)fs.fsyncSync(fd)
 }
 if(ids)A.deepEqual(keys,ids);
 function transfer(write,pos,b,at,n){
 let l=0,h=entries.length;
 while(l<h){const mid=(l+h)>>>1;if(entries[mid].end<=pos)l=mid+1;else h=mid}
 while(n){
 const x=entries[l],len=Math.min(n,x.end-pos),fd=handles[l++];
 if(!len)continue;
 A(pos>=x.start&&len>0);
 A.equal((write?fs.writeSync:fs.readSync)(fd,b,at,len,pos-x.start),len);
 if(write)dirty.add(fd);at+=len;pos+=len;n-=len
 }
 }
 return {keys,copy:(a,d,k,n)=>transfer(false,a,d,k,n),append:(p,b)=>transfer(true,p,b,0,b.length),
 flush(){for(const f of dirty)fs.fsyncSync(f);dirty.clear()},
 close(){for(const f of handles)fs.closeSync(f)}}
}
module.exports={tree,layout};
