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
  document.querySelector('.intro p').textContent='Choose a trusted FreeArc file. Your original stays intact.';
  document.querySelector('small').textContent='WINDOWS';
  document.querySelector('#drop strong').textContent='Select a local archive';
  document.querySelector('footer').textContent='Local extraction · Trusted files only · Each run creates a new folder.';
  $('reset').hidden=$('report').hidden=true;
  $('tag').textContent='Keep original';
  $('free').parentElement.remove();
  document.querySelector('label').remove();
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
  function enable(){
    go.disabled=busy||active||!file||!folder||folder.free<total+file.files.length*4096+16777216;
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
    active=!!job.running;
    if(active){
      $('result').textContent=job.total?'Extracting · '+format(job.bytes)+' / '+format(job.total):'Checking archive and preparing files…';
      if(job.total)bar.value=job.bytes/job.total;else bar.removeAttribute('value');
    }else if(job.folder||job.error){
      bar.value=job.folder?1:0;
      $('result').textContent=job.error||'CRC verified · '+job.folder;
      folder=null;
      render();
    }
    enable();
  }
  async function request(key){
    busy=true;enable();
    try{
      const r=await api(key);
      if(key==='extract')return display(r);
      if(key==='source')file=r.files?r:null;
      else folder=r.destination?r:null;
      bar.value=0;
      render();
      $('result').textContent=r.error||(!file?'Select an archive to inspect its contents.':!folder?'Choose an output folder.':
        folder.free<total+file.files.length*4096+16777216?'Insufficient space on this drive.':'Ready to extract and verify.');
    }catch(e){$('result').textContent=e.message}
    finally{busy=false;enable()}
  }
  $('open').onclick=()=>request('source');
  dest.onclick=()=>request('destination');
  go.onclick=()=>request('extract');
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
