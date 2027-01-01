'use strict';
const fs=require('node:fs'), path=require('node:path'), net=require('node:net');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {inspect}=require('./extract.cjs');
const {processFrames,sparse}=require('./engine13.cjs');
const {read,write,latest,save,S}=require('./journal9.cjs');
const {tree}=require('./tree11.cjs');
const {sha,M}=require('./common.cjs');
const real=fs.realpathSync.native;
const id=fd=>{const st=fs.fstatSync(fd,{bigint:true});return st.dev+'-'+st.ino};
const stage=root=>path.join(root,'work','stage9-current');
function regular(file,flags) {
  const st=fs.lstatSync(file,{bigint:true});
  assert(st.isFile() && st.nlink===1n && real(file)===file,'Expected a regular file without links');
  const fd=fs.openSync(file,flags);
  const now=fs.fstatSync(fd,{bigint:true});
  assert(now.ino===st.ino && now.dev===st.dev && now.nlink===1n,'File identity changed');
  return fd;
}
function probe(fd) {
  const result=require('node:child_process').spawnSync(path.join(__dirname,'sparse9.exe'),
    ['probe','0'],{stdio:[fd,'pipe','pipe'],encoding:'utf8',windowsHide:true});
  assert(result.status===0 && /^\d+$/.test(result.stdout.trim()),
    'Requires local NTFS with sparse support and a single uncompressed, unencrypted file.');
  return Number(result.stdout);
}
function outputHash(out,n) {
  const hash=createHash('sha256');
  for(let p=0;p<n;p+=8*M){
    const b=Buffer.alloc(Math.min(8*M,n-p));
    out.copy(p,b,0,b.length);
    hash.update(b);
  }
  return hash;
}
function lock(root) {
  // Windows drops the named pipe when the worker exits, even on a crash.
  const server=net.createServer(socket=>socket.destroy());
  return new Promise((resolve,reject)=>{
    server.once('error',()=>reject(Error('This recovery job is already running or cannot be locked.')));
    server.listen('\\\\.\\pipe\\streamlab-'+sha(root.toLowerCase()),()=>resolve(server));
  });
}
async function prepare(file,parent,selectedId) {
  assert(!fs.lstatSync(file).isSymbolicLink(),'Do not select a symlink');
  file=real(file);parent=real(parent);
  assert(/^[a-z]:\\/i.test(file) && /^[a-z]:\\/i.test(parent),'Local drives only');
  assert(!file.toLowerCase().endsWith('\\working.arc'),'Use Resume for a working archive');
  const input=regular(file,'r+');
  let out,journal,manifest;
  try {
    assert.equal(id(input),selectedId,'Selected archive changed');
    assert.equal(fs.fstatSync(input).dev,fs.statSync(parent).dev,'Choose the same NTFS volume');
    const allocated=probe(input);
    const info=await inspect(input);
    const disk=fs.statfsSync(parent);
    const reserve=2*S+16*M+4096*info.files.length;
    assert(disk.bavail*disk.bsize>=reserve+Math.max(0,info.size-allocated),
      'Not enough free space even with reclamation');
    for(const frame of info.frames)frame.push(sha(read(input,frame[0],frame[1]-frame[0])));
    const root=fs.mkdtempSync(path.join(parent,'StreamLab-'));
    const dir=stage(root);
    fs.mkdirSync(dir,{recursive:true});
    fs.mkdirSync(path.join(root,'unpacked'));
    out=tree(root,info.files);
    journal=fs.openSync(path.join(dir,'state.log'),'wx+');
    write(journal,0,Buffer.alloc(2*S));
    const raw=Buffer.from(JSON.stringify({...info,format:1,allocated,keys:out.keys,ids:[id(input),id(journal)]}));
    manifest=fs.openSync(path.join(dir,'manifest.json'),'wx');
    write(manifest,0,raw);
    fs.fsyncSync(manifest);
    save(journal,{seq:0,p:42,pos:0,i:0,crc:0,used:0,pending:[],digest:sha(Buffer.alloc(0)),pin:sha(raw)},Buffer.alloc(0));
    const target=path.join(dir,'working.arc');
    assert(!fs.existsSync(target));
    // Only move the input after the output tree and initial checkpoint are durable.
    fs.renameSync(file,target);
    return root;
  } finally {
    out?.close();
    for(const fd of [input,journal,manifest])if(fd!==undefined)fs.closeSync(fd);
  }
}
async function resume(folder,progress,cut='') {
  const root=real(folder),dir=stage(root);
  assert(/^StreamLab-[a-z0-9_-]{6}$/i.test(path.basename(root)) && real(dir)===dir,'Choose a StreamLab job folder');
  const guard=await lock(root);
  let input,journal,manifest,out;
  try {
    manifest=regular(path.join(dir,'manifest.json'),'r');
    const length=fs.fstatSync(manifest).size;
    assert(length<16*M);
    const raw=read(manifest,0,length);
    journal=regular(path.join(dir,'state.log'),'r+');
    assert.equal(fs.fstatSync(journal).size,2*S);
    const state=latest(journal);
    assert.equal(state.pin,sha(raw),'Manifest does not match journal');
    const info=JSON.parse(raw);
    assert.equal(info.format,1);
    input=regular(path.join(dir,'working.arc'),'r+');
    assert.deepEqual(info.ids,[id(input),id(journal)],'Working files were replaced');
    assert.equal(fs.fstatSync(input).size,info.len);
    probe(input);
    const done=state.seq===info.frames.length;
    assert.equal(state.p,done?info.len:info.frames[state.seq][0]);
    for(const [a,b,sum] of info.frames.slice(state.seq)){
      assert.equal(sha(read(input,a,b-a)),sum,'Unread source data has changed');
    }
    out=tree(root,info.files,info.keys);
    const hash=outputHash(out,state.pos);
    assert.equal(hash.copy().digest('hex'),state.digest,'Committed output changed');
    function release(p,digest){
      if(p===info.len && digest)assert.equal(outputHash(out,info.size).digest('hex'),digest,'Output verification failed');
      return sparse(input,p===info.len?p:Math.floor(p/65536)*65536);
    }
    function notify(msg){
      progress({...msg,released:Math.max(0,info.allocated-msg.allocated),workspace:root});
    }
    notify({seq:state.seq,bytes:state.pos,total:info.size,allocated:release(state.p)});
    processFrames({input,out,info,state,hash,journal,release,crcOnly:true,progress:notify,cut,
      crash:point=>{if(cut && point===cut)process.kill(process.pid,'SIGKILL')}});
    return path.join(root,'unpacked');
  } finally {
    guard.close();
    out?.close();
    for(const fd of [input,journal,manifest])if(fd!==undefined)fs.closeSync(fd);
  }
}
module.exports={id,prepare,resume};
if(require.main===module){
  const [mode,file,parent,selected]=process.argv.slice(2);
  let root;
  const send=data=>console.log(JSON.stringify(data));
  (async()=>{
    assert(mode==='resume'||mode==='reclaim');
    root=mode==='resume'?file:await prepare(file,parent,selected);
    send({workspace:root});
    send({folder:await resume(root,send)});
  })().catch(e=>{console.error(e.message+(root?' Job: '+root:''));process.exitCode=1});
}
