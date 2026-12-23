// SVG primitives in the reference PNG's coordinate system. All dimensions are in px.
window.BoardKit = (() => {
  const pink='#eb94f2', violet='#8986fa'
  const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
  const at=(x,y,content)=>`<g transform="translate(${+x} ${+y})">${content}</g>`
  const times=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
  const icon=(id,x,y,size=24,color='#191919')=>`<use href="#${esc(id)}" x="${x-size/2}" y="${y-size/2}" width="${size}" height="${size}" stroke="${esc(color)}" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`
  function board(title='Base Board',width=915,height=1228){
    const sy=Math.min(width/915,height/1228)
    return (title ? `<rect x="-3" y="-66" width="181" height="45" rx="10" fill="white"/>
    <text x="88" y="-37" text-anchor="middle" font-size="17" font-weight="600" letter-spacing="2" fill="#777">${esc(title)}</text>` : "") + `<g transform="scale(${width/915} ${sy})">
    <path style="filter:drop-shadow(0 2px 4px #0001)" fill="#fff" d="M24 0H93C108 0 105 12 121 12H195C213 12 209 1 230 1H410C425 1 429 12 445 12H486C505 12 503 1 521 1H699C716 1 716 12 738 12H772C788 12 790 1 808 1H891Q915 1 915 25V1204Q915 1228 891 1228H696C675 1228 677 1217 655 1217H594C574 1217 573 1228 551 1228H276C258 1228 261 1217 241 1217H164C144 1217 146 1228 125 1228H24Q0 1228 0 1204V24Q0 0 24 0Z"/></g>`.replace(/1204|1217|1228/g,y=>Number(y)+height/sy-1228)
  }
  function chip(type='SMC',terminal=true,caption=type){
    const [w,h,count,span]=({SMC:[71,71,8,52],CPLD:[71,71,8,52],PCA9545:[117,62,10,92],Eeprom:[100,57,4,38],VRD:[85,57,4,51]})[type]
    const square=w===h, leg=square?13:count===4?9:12
    const pins=times(count,i=>[-1,1].map(d=>`<rect x="${i*span/(count-1)-span/2-(square?1.5:2.25)}" y="${d<0?-h/2-leg:h/2-1}" width="${square?3:4.5}" height="${leg+1}" rx="1.5"/>`).join(''))
    const face=square?'<path fill="#f1f1f1" d="M-22 -29H22L29 -22V22L22 29H-22L-29 22V-22Z"/>':`<rect x="${6-w/2}" y="${6-h/2}" width="${w-12}" height="${h-12}" rx="2" fill="#f1f1f1"/>`
    const ports=type==='PCA9545'?times(5,i=>at(-49+i*20.4,47,`<rect width="16.5" height="14" rx="2"/><text x="8" y="11" fill="white" font-size="10" text-anchor="middle">${i===4?'…':i}</text>`)):terminal && type==='SMC'?'<rect x="-21" y="53" width="44" height="14" rx="1"/>':''
    return `<g fill="#b5b5b5">${pins}${square?'<g transform="rotate(90)">'+pins+'</g>':''}</g>
    <rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="white" stroke="black" stroke-width="2" rx="5"/>${face}
    <text y="5" text-anchor="middle" fill="#555" font-family="Menlo,monospace" font-size="14">${esc(caption)}</text>${ports}`
  }
  function bus(label='I2c_1',length=520,customColor=null,pillWidth=0){
    const i2c=label.startsWith('I2c'),color=customColor|| (i2c?pink:violet)
    return (pillWidth ? '<g transform="translate(-114 0)">' : `<path d="M0 0H${+length}" stroke="${color}" stroke-width="2.8"/><circle r="5.8" fill="#eef0f6" stroke="${color}" stroke-width="2.8"/>`) + `
    <rect x="114" y="-20.5" width="${pillWidth||(i2c?103:167)}" height="41" rx="21" fill="${color}"/>
    <circle cx="134" r="12.5" fill="none" stroke="white" stroke-width="1.5"/>
    ${i2c?'<path stroke="white" stroke-width="4" d="M122 -3h4m4 0h8m4 0h4M122 3h10m4 0h10"/>':'<path stroke="white" stroke-width="1.8" d="M123 -4h22M122 0h24M123 4h22"/>'}
    <text x="156" y="6" fill="white" font-size="${i2c?17:20}" font-family="Menlo,monospace">${esc(label)}</text>${pillWidth?"</g>":""}`
  }
  const wire=(path,kind='I2c',color='',cls='')=>`<path class='${esc(cls)}' d="${esc(path)}" fill="none" stroke="${esc(color||(kind==='I2c'?pink:violet))}" stroke-width="2.8" stroke-linejoin="round"/>`
  const badge=(value='2')=>`<path d="M-17 13V0A17.5 17.5 0 1 1 0 17.5H-13Q-17 17.5-17 13" stroke="white" stroke-width="2" fill="#c60050"/><text fill="#fff" text-anchor="middle" font-size="${value==='i'?23:18}" font-weight="700" y="6">${esc(value)}</text>`
  const selection=()=>`<rect x="-77" y="-77" width="154" height="154" rx="12" fill="#476aff" opacity=".13"/><rect x="-71" y="-71" width="142" height="142" stroke="#223fff" stroke-width="1.5" fill="#dfebff"/>${[-71,71].map(x=>[-71,71].map(y=>`<circle cx="${x}" cy="${y}" r="5" fill="#193bff"/>`).join('')).join('')}`
  const port=(number=15,info=true)=>`<path d="M0 -12H12V-9H15V9H12V10H0Z" fill="#eee" stroke="#999"/><text x="21" y="5" font-size="17" font-family="monospace">${number==null?"":esc(number)}</text>`+(info?at(67,-16,badge('i')):"")
  function panel(name='SMC_BCUBoard',context){
    if(context) return `<h2>${esc(name)}</h2>
      <div class="kit-tabs"><button aria-pressed="true">配置</button><button aria-pressed="false">源字段</button></div>
      <p class="kit-origin">${esc(context.file)}<br>挂载于 ${esc(context.parent)}</p>`
    return `<foreignObject width="595" height="632" class="config"><section xmlns="http://www.w3.org/1999/xhtml">
      <div class="grip"></div><b>器件配置</b><h2>${esc(name)}</h2>
      <div class="tabs"><button class="on">配 置</button><button>读取器</button></div>
      <div class="intro">基本信息配置器件基础关联关系、属性，通过汇聚扫描配置SMC读取汇聚策略，根据事件、传感器等信息读取需求配置传感器<br/><span>BMC Studio板卡适配指南　 视频教程</span></div>
      <label>电路地址 <i>?</i><input placeholder="请填写"/></label>
      <p>必须和电路实际一致，否则 BMC 无法读写器。查 <span>芯片手册</span></p>
      <label>偏移地址宽度 <i>?</i><input placeholder="推荐值 1"/><kbd>TAB</kbd></label>
      <p>用来区分“基地址 + 偏移”的结构。查 <span>芯片手册。</span> 推荐宽度： 1 字节偏移即可寻址内部寄存器。</p>
      <span class="more">展开更多配置</span></section></foreignObject>`+
      ['Settings','Cable','Trash2'].map((id,i)=>at(431+i*54,56,`<circle r="22" fill="${i?'#f5f5f5':'#e0ebff'}"/>`+icon(id,0,0,21,i?'#171717':'#234aff'))).join('')
  }
  // Each command belongs to its own toolbar. Coordinates are local to the group.
  const actions={
    build:['Hammer','构建'], options:['ChevronDown','构建选项'], code:['Code','代码'], run:['Play','运行'], debug:['Bug','调试'], download:['BookDown','下载'],
    left:['PanelLeft','左侧栏'], bottom:['PanelBottom','底部面板'], right:['PanelRight','右侧栏'],
    minimize:['Minus','最小化'], restore:['Copy','还原窗口'], close:['X','关闭窗口'],
    split:['PanelLeft','分栏'], csr:['FileCode','CSR 源文件'], check:['CheckSquare','配置检查'], folder:['FolderOpen','文件目录'],
    board:['CircuitBoard','板卡'], chip:['Cpu','芯片'], connector:['MemoryStick','连接器'],
    undo:['Undo2','撤销'], redo:['Redo2','重做'], move:['Move','移动画布'], tree:['ListTree','拓扑层级'], keys:['Keyboard','快捷键'], tag:['Tag','标签'],
    layers:['Layers','图层'], out:['Minus','缩小'], fit:['','缩放比例'], in:['Plus','放大']
  }
  function action(id,size=24,color='#191919',percent=50){
    const [glyph,title]=actions[id]
    const width=id==='layers'?105:id==='fit'?52:size+12
    let body=icon(glyph,0,0,size,color)
    if(id==='connector') body=`<g transform="scale(${+size/30})" fill="none" stroke="${esc(color)}" stroke-width="1.9" stroke-linecap="round"><rect x="-13" y="-7" width="26" height="12" rx="3"/><path d="M-9 1V-2M-3 1V-2M3 1V-2M9 1V-2M-9 7v2M-3 7v2M3 7v2M9 7v2"/></g>`
    if(id==='layers') body=`<rect x="-52.5" y="-25" width="105" height="50" rx="24" fill="#f4f4f4"/>
      ${icon('Layers',-31,0,21)}<text x="-14" y="7" font-size="17">图层</text><path d="M29 -3h11l-5 6" fill="#999"/>`
    if(id==='fit') body=`<text class="zoom" y="7" font-family="monospace" font-weight="600" fill="#526bff" font-size="20" text-anchor="middle">${+percent}%</text>`
    const zoom={out:-1,in:1,fit:0}[id]
    return `<g data-command="${id}" ${zoom===undefined?'':'data-zoom="'+zoom+'"'} tabindex="0" role="button" aria-label="${title}"><title>${title}</title><rect x="${-width/2}" y="-18" width="${width}" height="36" rx="8" fill="transparent"/>${body}</g>`
  }
  const strip=(ids,start,y,step,size,color)=>ids.split(' ').map((id,i)=>at(start+i*step,y,action(id,size,color))).join('')
  const projectActions=()=>at(20,24,action('build',25,'#414141'))+at(49,24,action('options',18))+
    strip('code run debug download',109,24,58,25,'#414141')
  const layoutActions=()=>strip('left bottom right',20,24,58,25,'#414141')
  const windowActions=()=>strip('minimize restore close',20,24,58,24,'#414141')
  const frameActions=()=>projectActions()+at(321,0,layoutActions())+
    '<path d="M505 15v19" stroke="#bbb"/>'+at(532,0,windowActions())
  const hardwareActions=()=>strip('split csr check folder',20,22,46,21,'#555')
  const surface=w=>`<rect width="${w}" height="70" rx="23" fill="white" style="filter:drop-shadow(0 16px 24px #0001)"/>`
  const insertActions=()=>surface(198)+strip('board chip connector',34,35,65,31)
  const editActions=()=>surface(519)+strip('undo redo',42,35,57,28)+
    '<path d="M138 20v30m249 -30v30" stroke="#ccc"/>'+strip('move tree keys tag',176,35,58,28)+at(449.5,35,action('layers'))
  const toolbar=()=>insertActions()+at(211,0,editActions())
  const zoomControl=(percent=50)=>surface(189)+at(40,35,action('out',24,'#d2d9eb'))+
    at(88,35,action('fit',20,'#526bff',percent))+at(136,35,action('in',24,'#d2d9eb'))
  const canvasActions=(percent=45)=>toolbar()+at(1533,0,zoomControl(percent))
  return {action,projectActions,layoutActions,windowActions,frameActions,hardwareActions,insertActions,editActions,canvasActions,toolbar,zoomControl,board,chip,bus,wire,badge,selection,port,panel,icon,at}
})()
