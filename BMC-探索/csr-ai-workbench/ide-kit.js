(() => {
  const root=document.querySelector('#wm')
  const frame=root.querySelector('#kit-frame')
  frame.innerHTML=BoardKit.frameActions()
  const hint=document.createElement('div')
  hint.id='kit-feedback'
  hint.setAttribute('role','status')
  root.append(hint)
  let timer
  const send=cmd=>root.querySelector('#wm-session-frames iframe:not([hidden])')?.contentWindow.postMessage({type:'kit-command',cmd},location.origin)
  frame.onclick=e=>{
    const g=e.target.closest('[data-command]')
    if(!g)return
    const cmd=g.dataset.command
    if(cmd==='left')return root.querySelector('.conversation-sidebar [aria-label*="对话列表"],[aria-label="展开对话列表"]')?.click()
    if(cmd==='right')return send('split')
    if(cmd==='bottom')return root.querySelector('#wm-task-bubble summary').click()
    if(cmd==='code')return send('csr')
    if(cmd==='download')return send('delivery')
    if(cmd==='restore')return root.classList.toggle('kit-wide')
    clearTimeout(timer)
    hint.textContent=g.getAttribute('aria-label')+' · 本地预览未连接桌面环境'
    timer=setTimeout(()=>hint.textContent='',2400)
  }
  frame.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}}
})()
