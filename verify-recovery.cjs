'use strict';
// All destructive tests operate on fresh, exclusive copies of generated fixtures.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {prepare,resume,id}=require('./reclaim.cjs');
const {sha}=require('./common.cjs');
const [arg,folder,cut]=process.argv.slice(2);
async function verify(){
  if(arg==='--worker'){
    await resume(folder,()=>{},cut);
    throw Error('Expected forced termination');
  }
  const base=fs.realpathSync.native(arg);
  const sample=path.join(base,'sample9.arc');
  const original=sha(fs.readFileSync(sample));
  const ref=path.join(base,'ref9');
  const list=root=>fs.readdirSync(root,{recursive:true}).sort();
  async function start(){
    const dir=fs.mkdtempSync(path.join(base,'case-'));
    const copy=path.join(dir,'copy.arc');
    fs.copyFileSync(sample,copy,fs.constants.COPYFILE_EXCL);
    const fd=fs.openSync(copy,'r');
    const identity=id(fd);
    fs.closeSync(fd);
    return prepare(copy,dir,identity);
  }
  for(const point of ['flushed1','torn1','saved1','released1','torn2','saved2','released2','tamper']){
    const root=await start();
    const worker=spawnSync(process.execPath,[__filename,'--worker',root,point==='tamper'?'released1':point],
      {windowsHide:true,timeout:30000,encoding:'utf8'});
    assert.ifError(worker.error);
    assert.notEqual(worker.status,0);
    assert.equal(worker.stderr,'');
    if(point==='tamper'){
      const file=path.join(root,'unpacked','test','α.bin');
      const fd=fs.openSync(file,'r+');
      fs.writeSync(fd,Buffer.from([99]),0,1,0);
      fs.closeSync(fd);
      await assert.rejects(resume(root,()=>{}),/Committed output changed/);
      console.log('modified output rejected');
      continue;
    }
    const events=[];
    const result=await resume(root,m=>events.push(m));
    const first=events[0],last=events.at(-1);
    const expected={flushed1:0,torn1:0,saved1:1,released1:1,torn2:1,saved2:2,released2:2};
    assert.equal(first.seq,expected[point]);
    assert.equal(last.allocated,0);
    assert(last.released>0);
    if(first.seq===1)assert(first.released>0 && first.allocated>0);
    assert.deepEqual(list(result),list(ref));
    for(const f of list(ref))if(fs.statSync(path.join(ref,f)).isFile()){
      assert(fs.readFileSync(path.join(ref,f)).equals(fs.readFileSync(path.join(result,f))),f);
    }
    assert.equal(sha(fs.readFileSync(sample)),original);
    console.log(point,'resumed at',first.seq,'byte comparison passed');
  }
}
verify().catch(e=>{console.error(e);process.exitCode=1});
