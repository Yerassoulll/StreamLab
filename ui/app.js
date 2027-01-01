'use strict';
const $ = id => document.getElementById(id);
const GiB = 2 ** 30;
function plan(archive, output, free) {
  const minimum = Math.max(0, output - archive) + 64 * 2 ** 20;
  return {archive, output, free, minimum};
}
function format(n) {
  if (n < 1024) return n + ' B';
  const u = Math.min(4, Math.floor(Math.log2(n) / 10));
  return +(n / 1024 ** u).toFixed(3) + ' ' + ['B','KiB','MiB','GiB','TiB'][u];
}
if (typeof module !== 'undefined') module.exports = {plan};
else if (location.hostname==='127.0.0.1' && /^#[a-f0-9]{64}$/.test(location.hash)) desktop();
else start();
function start() {
  let state, version = 0;
  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  function update() {
    const valid = $('free').checkValidity();
    const free = valid ? Math.floor($('free').valueAsNumber * GiB) : 0;
    const {archive, output, minimum} = plan(state.size, state.output, free);
    const scale = Math.max(output, free, minimum);
    $('size').textContent = format(archive);
    $('unpacked').textContent = format(output);
    $('count').textContent = state.files.length;
    $('bars').replaceChildren();
    for (const [label, value] of [['Keep the full archive',output],['StreamLab lower bound',minimum],['Available space',free]]) {
      const block = document.createElement('div');
      const row = element('div',label);
      row.className = 'line';
      row.append(element('strong', !valid && label === 'Available space' ? '—' : format(value)));
      const track = document.createElement('div');
      track.className = 'track';
      const fill = document.createElement('div');
      fill.className = 'fill';
      fill.style.width = value / scale * 100 + '%';
      track.append(fill);
      block.append(row,track);
      $('bars').append(block);
    }
    $('report').disabled = !valid;
    $('result').className = !valid || free < minimum ? 'warn' : '';
    $('result').textContent = !valid ? 'Enter a valid amount of free space.' :
      free < minimum ? 'At least ' + format(minimum-free) + ' more space needed.' :
      free >= output ? 'The output fits on paper. Allow extra space for overhead.' :
      'Streaming may help. Peak space still needs verification.';
  }
  function show(name,size,files,demo) {
    state = {name,size,files,demo,output:files.reduce((sum,f)=>sum+f.size,0)};
    $('tag').textContent = demo ? 'Demo data' : 'Directory only';
    $('filename').textContent = name;
    $('message').textContent = '';
    $('rows').replaceChildren();
    for (const f of files) {
      const row = document.createElement('tr');
      row.append(element('td',f.name),element('td',format(f.size)));
      $('rows').append(row);
    }
    update();
  }
  function reset() {
    version++;
    $('free').value = 62;
    show('Example.arc',36*GiB,['Terrain','Materials','Audio','Scenes'].map((name,i) =>
      ({name:'Example/' + name + '.bin',size:[32,24,16,12][i]*GiB})),true);
  }
  async function load(file) {
    if (!file) return;
    const request = ++version;
    $('message').textContent = 'Reading directory…';
    try {
      const files = await inspectArchive(file);
      if (request !== version) return;
      if (state.demo) $('free').value = '';
      show(file.name,file.size,files,false);
    } catch {
      if (request === version) $('message').textContent = 'Cannot read this archive. Previous results are still displayed.';
    }
  }
  $('open').onclick = () => $('picker').click();
  $('picker').onchange = e => {load(e.target.files[0]); e.target.value='';};
  $('free').oninput = update;
  $('reset').onclick = reset;
  for (const type of ['dragover','dragleave','drop']) {
    window.addEventListener(type, event => {
      event.preventDefault();
      $('drop').classList.toggle('active',type === 'dragover');
      if (type === 'drop') load(event.dataTransfer.files[0]);
    });
  }
  $('report').onclick = () => {
    const report = {archiveName:state.name,demo:state.demo,units:'bytes',estimateOnly:true,
      ...plan(state.size,state.output,Math.floor($('free').valueAsNumber*GiB)),files:state.files};
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    link.download = 'streamlab-report.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),5000);
  };
  reset();
}
