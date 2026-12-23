const $=q=>document.querySelector(q)
const catalog=[
  ['板卡','CircuitBoard','Base Board','board',['Base Board'],[-3,-66,918,1294]],
  ...['SMC','CPLD','PCA9545','Eeprom','VRD'].map((type,i)=>['芯片封装','Cpu',type,'chip',[type],[
    [-49,-49,98,116],[-49,-49,98,98],[-60,-43,120,104],[-51,-38,102,76],[-44,-38,88,76]][i]]),
  ['总线与端口','Cable','I2C','bus',['I2c_1',520],[-8,-21,530,42]],
  ['总线与端口','Cable','HiSport','bus',['HiSport_1',520],[-8,-21,530,42]],
  ['总线与端口','Workflow','分支连线','wire',['M0 0H140Q158 0 158 18V90','I2c'],[-2,-2,162,94]],
  ['总线与端口','Unplug','连接端口','port',[15],[-1,-36,88,49]],
  ['状态与配置','Scan','选中框','selection',[],[-77,-77,154,154]],
  ['状态与配置','Info','问题角标','badge',['2'],[-20,-20,40,40]],
  ['状态与配置','Settings','器件配置','panel',['SMC_BCUBoard'],[0,0,595,632]],
  ['画布专属动作','Layers','底部组合工具栏','toolbar',[],[0,0,730,70]],
  ['画布专属动作','Plus','缩放控件','zoomControl',[45],[0,0,189,70]],
  ['芯片封装','Cpu','SMC · 无端子','chip',['SMC',false],[-49,-49,98,98]],
  ['框架统一动作','PanelRight','框架操作栏','frameActions',[],[0,0,689,48]],
  ['框架统一动作','Hammer','工程操作','projectActions',[],[0,0,303,48]],
  ['框架统一动作','PanelLeft','面板布局','layoutActions',[],[0,0,156,48]],
  ['框架统一动作','Copy','窗口控制','windowActions',[],[0,0,156,48]],
  ['硬件适配动作','FileCode','硬件适配操作栏','hardwareActions',[],[0,0,178,44]],
  ['画布专属动作','CircuitBoard','插入器件','insertActions',[],[0,0,198,70]],
  ['画布专属动作','Undo2','编辑与视图','editActions',[],[0,0,519,70]],
  ['画布专属动作','Layers','图层菜单','action',['layers'],[-53,-25,106,50]],
  ['画布专属动作','Move','画布操作全览','canvasActions',[45],[0,0,1722,70]]
]
let scale, item
const sections = [
  { id: 'actions', title: '操作组件', items: [16,17,18,19,20,24,21,22,23,14,13] },
  { id: 'devices', title: '器件组件', items: [0,1,15,2,3,4,5,6,7,8,9,10,11,12] }
]

for (const { id, title, items } of sections) {
  const section = document.createElement('section')
  section.className = 'catalog-section'
  section.dataset.category = id
  section.setAttribute('aria-labelledby', id + '-heading')
  section.innerHTML = `<h2 id="${id}-heading">${title}</h2>`
  let group
  for (const index of items) {
    const [category, glyph, name] = catalog[index]
    if (group !== category) {
      group = category
      section.insertAdjacentHTML('beforeend', `<h3>${category}</h3>`)
    }
    section.insertAdjacentHTML('beforeend', `<a href="#${index}"><svg width="20" height="20" aria-hidden="true">${BoardKit.icon(glyph,10,10,18,'currentColor')}</svg>${name}</a>`)
  }
  $('nav').append(section)
}
function zoom(factor){
  const [,,w,h]=item[5]
  const frame=$('#stage')
  scale=factor?Math.max(.1,Math.min(6,factor)):Math.min(2,(frame.clientWidth-52)/w,(frame.clientHeight-52)/h)
  const svg=$('#preview svg')
  svg.style.width=w*scale+'px'
  svg.style.height=h*scale+'px'
  $('#preview').style.minWidth=w*scale+40+'px'
  $('#preview').style.minHeight=h*scale+40+'px'
  $('#fit').textContent=Math.round(scale*100)+'% · 适应'
}
function show(){
  const index=Number(location.hash.slice(1)||16)
  item=catalog[index]||catalog[1]
  const [,,title,method,args,box]=item
  for (const link of document.querySelectorAll('nav a')) {
    if (catalog[Number(link.hash.slice(1))] === item) link.setAttribute('aria-current', 'true')
    else link.removeAttribute('aria-current')
  }
  $('#name').textContent=title
  $('#size').textContent=box[2]+' × '+box[3]+' px'
  $('code').textContent='BoardKit.'+method+'('+args.map(a=>JSON.stringify(a)).join(', ')+')'
  $('#preview').innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}">${BoardKit[method](...args)}</svg>`
  $('#notice').textContent=''
  $('#commands').replaceChildren()
  if($('#preview [data-command]')){
    const back=document.createElement('button')
    back.textContent='整组'
    back.onclick=show
    $('#commands').append(back)
  }
  $('#scope').textContent=$('#preview [data-command]') ? item[0]+' · 动作名称按图标暂拟，点击可单独查看' : '器件组件 · '+item[0]
  for (const g of document.querySelectorAll('#preview [data-command]')){
    const b=document.createElement('button')
    b.textContent=g.getAttribute('aria-label')
    b.onclick=()=>showAction(g)
    $('#commands').append(b)
  }
  zoom()
}
$('#fit').onclick=()=>zoom()
$('#out').onclick=()=>zoom(scale/1.25)
$('#plus').onclick=()=>zoom(scale*1.25)
$('#copy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('code').textContent);$('#notice').textContent='已复制'}
  catch{getSelection().selectAllChildren($('code'));$('#notice').textContent='已选中，请复制'}
}
$('#save').onclick=()=>{
  const svg=$('#preview svg').cloneNode(true)
  svg.removeAttribute('style')
  svg.setAttribute('font-family','Avenir Next, Arial, sans-serif')
  svg.setAttribute('width',item[5][2]);svg.setAttribute('height',item[5][3])
  if(svg.querySelector('use')){
    const defs=document.createElementNS(svg.namespaceURI,'defs')
    for(const id of new Set([...svg.querySelectorAll('use')].map(u=>u.getAttribute('href'))))defs.append($(id).cloneNode(true))
    svg.prepend(defs)
  }
  if(item[3]==='panel'){
    const originals=$('#preview svg').querySelectorAll('foreignObject *')
    svg.querySelectorAll('foreignObject *').forEach((n,i)=>{
      const css=getComputedStyle(originals[i])
      for(const k of ['box-sizing','display','font','color','background','padding','margin','width','height','border','border-radius','position','top','left','right','align-items','flex','line-height','text-align'])n.style.setProperty(k,css.getPropertyValue(k))
    })
  }
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}))
  a.download=item[2]+'.svg';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
window.onhashchange=show
window.onresize=()=>zoom()
show()
if (location.hash) $('nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })

function showAction(g){
  const key=g.dataset.command
  const box=key==='layers'?[-53,-25,106,50]:[-28,-25,56,50]
  const args=key==='fit'?[key,20,'#526bff',45]:[key]
  item=[item[0],'',g.getAttribute('aria-label'),'action',args,box]
  $('#name').textContent=item[2]
  $('#size').textContent=box[2]+' × '+box[3]+' px'
  $('code').textContent='BoardKit.action('+args.map(a=>JSON.stringify(a)).join(', ')+')'
  $('#preview').innerHTML=`<svg viewBox="${box.join(' ')}">${BoardKit.action(...args)}</svg>`
  $('#notice').textContent=''
  for(const b of $('#commands').children)b.setAttribute('aria-pressed',b.textContent===item[2])
  zoom(3)
}
$('#preview').onclick=e=>{
  const g=e.target.closest('[data-command]')
  if(g)showAction(g)
}
$('#preview').onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('[data-command]'))showAction(e.target)}
$('nav').onclick=e=>{if(e.target.closest('a')?.hash===location.hash)show()}
