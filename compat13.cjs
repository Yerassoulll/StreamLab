'use strict';
const fs=require('fs'),path=require('path'),A=require('assert/strict'),{layout}=require('./tree11.cjs');
function checkHeader(header){
 A(['444828e01f80101f08','444828e01f80f01f00'].includes(header),'unsupported LOLZ profile');
 return header
}
function directories(root,files,dirs,create=false){
 const occupied=new Set(layout(root,files).map(x=>x.file.toLowerCase())),paths=new Set();
 for(const raw of dirs){
 const name=raw.replaceAll('\\','/');
 const test=layout(root,[[0,0,name+'/entry.bin']])[0];
 let current=root;
 for(const piece of name.split('/')){
 current=path.join(current,piece);
 A(!occupied.has(current.toLowerCase()),'file-directory collision');
 paths.add(current)
 }
 }
 if(create){
 A.equal(fs.realpathSync.native(root),root);
 for(const d of paths){
 if(!fs.existsSync(d))fs.mkdirSync(d);
 const st=fs.lstatSync(d);A(st.isDirectory()&&!st.isSymbolicLink());A.equal(fs.realpathSync.native(d),d)
 }
 }
 return [...paths]
}
module.exports={checkHeader,directories};
