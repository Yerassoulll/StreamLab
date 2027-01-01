'use strict';
const fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const {execFile,spawn}=require('node:child_process');
const {inspect,extract}=require('./extract.cjs');
const run=require('node:util').promisify(execFile);
const [launcher,edge,mode,...args]=process.argv.slice(2);
const token=require('node:crypto').randomBytes(32).toString('hex');
let source,selected,destination,busy=false,origin,last=Date.now(),job={};
async function action(key) {
  if(key==='status') return job;
  if(busy||job.running) throw Error('Operation in progress');
  busy=true;
  try {
    if(key==='source'||key==='destination'){
      job={};
      if(key==='source')source=null;else destination=null;
      const file=(await run(launcher,['--'+key],{timeout:300000})).stdout.trim();
      if(!file)return {};
      if(key==='destination'){
        const d=fs.statfsSync(file);
        destination=file;
        return {destination,free:d.bavail*d.bsize};
      }
      const fd=fs.openSync(file,'r');
      try{
        const meta=await inspect(fd);
        source=file;
        selected=require('./reclaim.cjs').id(fd);
        return {name:path.basename(file),size:meta.len,files:meta.files.map(([size,,name])=>({name,size}))};
      }finally{fs.closeSync(fd)}
    }
    let command;
    if(key==='resume'){
      const root=(await run(launcher,['--resume'],{timeout:300000})).stdout.trim();
      if(!root)return {cancelled:true};
      command=['reclaim.cjs','resume',root];
    }else{
      if(!['extract','reclaim'].includes(key)||!source||!destination)throw Error('Choose a file and folder first.');
      command=key==='reclaim'?['reclaim.cjs','reclaim',source,destination,selected]:['extract.cjs',source,destination];
    }
    const proc=spawn(process.execPath,[path.join(__dirname,command[0]),...command.slice(1)],
      {windowsHide:true,stdio:['ignore','pipe','pipe']});
    destination=null;
    if(key!=='extract')source=null;
    job={running:true,mode:key};
    let error='',folder;
    require('node:readline').createInterface({input:proc.stdout}).on('line',s=>{
      try{
        const data=JSON.parse(s);
        if(data.folder)folder=data.folder;else Object.assign(job,data);
      }catch{error='Invalid decoder response'}
    });
    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data',s=>error=(error+s).slice(-1024));
    proc.on('error',e=>error=e.message);
    proc.on('close',code=>{
      job={...job,running:false,...(code===0&&folder?{folder}:{error:error.trim()||'Extraction failed'})};
      last=Date.now();
    });
    return job;
  }finally{busy=false}
}
const types={'/':'text/html','/style.css':'text/css','/logo.svg':'image/svg+xml',
 '/app.js':'text/javascript','/archive.js':'text/javascript','/desktop.js':'text/javascript'};
const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('X-Content-Type-Options','nosniff');
  if('http://'+req.headers.host!==origin)return res.writeHead(403).end();
  if(req.method==='GET'&&Object.hasOwn(types,req.url)){
    let data=fs.readFileSync(path.join(__dirname,'ui',req.url==='/'?'index.html':req.url.slice(1)));
    if(req.url==='/')data=data.toString().replace("connect-src 'none'","connect-src 'self'");
    return res.writeHead(200,{'Content-Type':types[req.url]+'; charset=utf-8'}).end(data);
  }
  if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-streamlab']!==token)
    return res.writeHead(403).end();
  last=Date.now();
  res.setHeader('Content-Type','application/json');
  try{res.end(JSON.stringify(await action(req.url.slice(1))))}
  catch(e){res.end(JSON.stringify({error:e.message}))}
});
if(mode==='--extract'){
  extract(...args).then(console.log).catch(e=>{console.error(e.message);process.exitCode=1});
}else{
  server.listen(0,'127.0.0.1',()=>{
    origin='http://127.0.0.1:'+server.address().port;
    spawn(edge,['--app='+origin+'/#'+token,'--window-size=1190,900'],{detached:true,stdio:'ignore'}).unref();
    setInterval(()=>{if(!busy&&!job.running&&Date.now()-last>90000)server.close()},15000).unref();
  });
}
