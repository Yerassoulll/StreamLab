'use strict';
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {sha}=require('./common.cjs');
const root=process.argv[2];
for(const name of ['sample8','sample9','bad-crc','unsafe']){
  const target=fs.mkdtempSync(path.join(root,'verify-'));
  const arc=path.join(root,name+'.arc');
  const before=sha(fs.readFileSync(arc));
  const p=spawnSync(path.resolve('dist/win-x64/StreamLab.exe'),['--extract',arc,target],{windowsHide:true,timeout:120000});
  if(p.error)throw p.error;
  assert.equal(before,sha(fs.readFileSync(arc)));
  const ok=name.startsWith('sample');
  assert.equal(p.status,ok?0:1,name);
  if(ok){
    const dest=path.join(target,fs.readdirSync(target)[0],'unpacked');
    const ref=path.join(root,'ref'+name.slice(-1));
    const list=d=>fs.readdirSync(d,{recursive:true}).sort();
    assert.deepEqual(list(dest),list(ref));
    for(const f of list(ref)){
      if(fs.statSync(path.join(ref,f)).isFile()){
        assert(fs.readFileSync(path.join(dest,f)).equals(fs.readFileSync(path.join(ref,f))),f);
      }
    }
  }
  if(name==='unsafe')assert.equal(fs.readdirSync(target).length,0);
  console.log(name,ok?'byte comparison passed':'rejected','source unchanged');
}
