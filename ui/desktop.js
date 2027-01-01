'use strict';
function desktop() {
  const token=location.hash.slice(1);
  const api=async key=>{
    const response=await fetch('/'+key,{method:'POST',headers:{'X-StreamLab':token}});
    if(!response.ok)throw Error('Session expired. Reopen StreamLab.');
    return response.json();
  };
  document.title='StreamLab · Extract';
  document.querySelector('h1').textContent='Extract an archive';
  document.querySelector('.intro p').textContent='Inspect a trusted FreeArc archive and choose how to unpack it.';
  document.querySelector('small').textContent='WINDOWS';
  document.querySelector('#drop strong').textContent='Select a local archive';
  document.querySelector('footer').textContent='Local extraction · Trusted files only · Keep recovery folders on their original volume.';
  $('reset').hidden=$('report').hidden=true;
  $('tag').textContent='Keep original';
  $('free').parentElement.remove();
  document.querySelector('label[for=free]').remove();
  const dest=document.createElement('button');
  dest.textContent='Choose output folder';
  document.querySelector('.panel .hint').before(dest);
  document.querySelector('.panel .hint').textContent='A new subfolder will be created here.';
  $('result').nextElementSibling.textContent='StreamLab verifies each file against its CRC. Use trusted archives only.';
  const go=document.createElement('button'), bar=document.createElement('progress');
  go.textContent='Extract & verify';
  go.className='primary';
  $('result').before(bar);
  $('result').after(go);
  let file,folder,total=0,busy=false,active=false;
  $('modes').hidden=false;
  let reclaim=false;
  const need=()=> (reclaim ? Math.max(0,total-(file?.size||0))+64*2**20 : total)
      +(file?.files.length||0)*4096+16777216;
  function toggle(value){
    reclaim=value;
    $('keep').setAttribute('aria-pressed',String(!value));
    $('reclaim').setAttribute('aria-pressed',String(value));
    $('consent').checked=false;
    $('risk').hidden=!value;
    $('tag').textContent=value?'Experimental':'Keep original';
    $('modeHint').textContent=value?'Same NTFS volume only · 64 MiB journal':'Preserve the archive and write to a new folder.';
    go.classList.toggle('danger',value);
    go.textContent=value?'Extract & reclaim space':'Extract & verify';
    render();
    selection();
  }
  function selection(){
    $('result').textContent=!file?'Select an archive to inspect its contents.':!folder?'Choose an output folder.':
      folder.free<need()?'Insufficient space on this drive.':reclaim?'Peak space may exceed this estimate. Check your backup.':'Ready to extract and verify.';
  }
  $('keep').onclick=()=>toggle(false);
  $('reclaim').onclick=()=>toggle(true);
  $('consent').onchange=()=>enable();
  $('resume').onclick=()=>{
    if(confirm('Resume only a trusted StreamLab job. Remaining processed archive bytes will be permanently discarded. Select the original StreamLab-XXXXXX folder containing work and unpacked.'))request('resume');
  };
  function enable(){
    go.disabled=busy||active||!file||!folder||folder.free<need()||(reclaim&&!$('consent').checked);
    for(const key of ['resume','keep','reclaim','consent'])$(key).disabled=busy||active;
    dest.disabled=$('open').disabled=busy||active;
  }
  function render(){
    total=file?file.files.reduce((s,f)=>s+f.size,0):0;
    $('size').textContent=file?format(file.size):'—';
    $('unpacked').textContent=file?format(total):'—';
    $('count').textContent=file?file.files.length:'—';
    $('filename').textContent=file?file.name:'Archive contents';
    $('rows').replaceChildren();
    for(const f of file?.files||[]){
      const row=$('rows').insertRow();
      row.insertCell().textContent=f.name;
      row.insertCell().textContent=format(f.size);
    }
    dest.textContent=folder?.destination||'Choose output folder';
    $('bars').textContent=folder?'Free on target drive · '+format(folder.free):'';
    enable();
  }
  function display(job){
    if(job.cancelled)return;
    if(job.running && !active)$('meter').textContent=$('workspace').textContent='';
    active=!!job.running;
    if(job.workspace)$('workspace').textContent='Recovery folder · '+job.workspace;
    if(job.released!==undefined)$('meter').textContent='Checkpoint '+job.seq+' · '+format(job.released)+' reclaimed';
    if(active){
      $('result').textContent=job.total?'Extracting · '+format(job.bytes)+' / '+format(job.total):'Checking archive and preparing files…';
      if(job.total)bar.value=job.bytes/job.total;else bar.removeAttribute('value');
    }else if(job.folder||job.error){
      bar.value=job.folder?1:0;
      folder=null;
      if(job.mode!=='extract'){file=null;toggle(false)}
      render();
      $('result').textContent=job.error||'CRC verified · '+job.folder;
    }
    enable();
  }
  async function request(key){
    busy=true;enable();
    try{
      const r=await api(key);
      if(['extract','resume','reclaim'].includes(key))return display(r);
      $('consent').checked=false;
      if(key==='source')file=r.files?r:null;
      else folder=r.destination?r:null;
      bar.value=0;
      render();
      selection();
      if(r.error)$('result').textContent=r.error;
    }catch(e){$('result').textContent=e.message}
    finally{busy=false;enable()}
  }
  $('open').onclick=()=>request('source');
  dest.onclick=()=>request('destination');
  go.onclick=()=>{
    if(reclaim && (!$('consent').checked || !confirm('Permanently consume '+file.name+'? The selected archive will be moved and cannot be restored from the journal.')))return;
    $('meter').textContent=$('workspace').textContent='';
    request(reclaim?'reclaim':'extract');
  };
  $('result').textContent='Select an archive to inspect its contents.';
  bar.value=0;
  render();
  let polling=false;
  setInterval(async()=>{
    if(polling||busy)return;
    polling=true;
    try{
      const r=await api('status');
      if(!busy&&(active||r.running))display(r);
    }catch{$('result').textContent='Connection lost. Check your output before retrying.'}
    finally{polling=false}
  },1000);
}
