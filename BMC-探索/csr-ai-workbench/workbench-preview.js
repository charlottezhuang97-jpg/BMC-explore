(() => {
  const canvas = document.querySelector('.hardware-preview-frame');
  let latest = null, pending = false;
  const selected=document.createElement('button');
  selected.id='kit-context';
  selected.hidden=true;
  document.querySelector('#composer').before(selected);
  window.addEventListener('message',e=>{
    if(e.origin!==location.origin||e.source!==canvas.contentWindow||e.data?.type!=='kit-selection')return;
    const c=e.data.context;
    selected.hidden=!c;
    selected.textContent=c?'↗  '+c.id:'';
    selected.title=c?'围绕 '+c.id+' 提问':'';
    selected.onclick=()=>{
      const input=document.querySelector('#request');
      if(!input.value.trim())input.value='查看 '+c.id+' 的挂载关系';
      input.focus();
    };
    document.querySelector('#composer').dispatchEvent(new CustomEvent('kit-context',{detail:c}));
  });
  function sync() {
    canvas.contentWindow.postMessage({type:'csr-prediction',step:latest},location.origin);
  }
  canvas.addEventListener('load',sync);
  window.addEventListener('csr-progress', ({detail}) => {
    const {view,...progress}=detail;
    const step = detail.general || detail.phase==='idle' ? null : progress;
    pending ||= JSON.stringify(step)!==JSON.stringify(latest);
    latest = step;
    if (view==='graph' && pending) { pending=false; sync(); }
  });
  document.querySelector('#chat-pane').addEventListener('click', event => {
    if (event.target.closest('[data-action="locate"]')) sync();
  });
})();
window.addEventListener('message',e=>{
  if(e.origin!==location.origin || e.data?.type!=='kit-command')return
  if(e.source!==parent&&e.source!==document.querySelector('.hardware-preview-frame').contentWindow)return
  const cmd=e.data.cmd
  if(cmd==='split'){
    const split=document.querySelector('#main-split')
    split.classList.toggle('no-chat')
    if(document.querySelector('#graph-view').hidden)document.querySelector('[data-view="graph"]').click()
    return
  }
  const view=({csr:'source',check:'changes',delivery:'delivery'})[cmd]
  if(view)document.querySelector('[data-view="'+view+'"]').click()
})
