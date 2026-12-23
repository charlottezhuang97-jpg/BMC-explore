const {at,chip,board,bus,wire,port,badge,selection,panel,icon}=BoardKit
const studio=document.querySelector('#studio')
const row=(names,x,y,gap,size,color)=>names.split(' ').map((name,i)=>icon(name,x+i*gap,y,size,color)).join('')
const chips=[
  ['PCA9545',1396,333],['Eeprom',1218,604],['SMC',1394,603],['CPLD',1573,602],
  ['PCA9545',1751,602],['VRD',1217,868],['SMC',1216,1127]
]
studio.innerHTML=`
<defs>
 <pattern id="grid" width="47.25" height="47.25" x="68" y="145" patternUnits="userSpaceOnUse"><path d="M0 47.25V0H47.25" stroke="#252936" stroke-opacity=".055" stroke-width="2" fill="none"/></pattern>
 <linearGradient id="mark" x2=".8" y2="-.3"><stop stop-color="#36e1ff"/><stop offset=".56" stop-color="#4f71ff"/><stop offset="1" stop-color="#0d35ce"/></linearGradient>
 <clipPath id="bounds"><rect x="68" y="71" width="2711" height="1466" rx="20"/></clipPath>
</defs>
<rect width="2802" height="1638" fill="#f7f7f9"/>
<rect x="68" y="71" width="2711" height="1466" rx="20" fill="#edf0f6"/>
<rect x="68" y="145" width="2698" height="1392" fill="url(#grid)"/>
<path fill="url(#mark)" d="M17 30Q17 21 26 21H41A9 9 0 0 1 45 38A9 9 0 0 1 41 55H26Q17 55 17 46Z"/>
${icon('Cpu',32,38,25,'white')}
<text x="74" y="36" font-weight="700" font-size="24" fill="#191919">TaiShan 200 Server</text>
<text x="78" y="55" fill="#999" font-size="13">2025-11-14 12:00:00</text>
<rect x="311" y="15" width="52" height="28" rx="5" fill="none" stroke="#afbdff"/>
<text x="315" y="35" font-size="17" font-weight="600" letter-spacing="1" fill="#c0caff">2280</text>
${icon('ChevronDown',382,29,22)}
${at(2093,13,BoardKit.frameActions())}
<rect x="13" y="109" width="40" height="41" rx="12" fill="#eaedfa"/>
${icon('Network',33,129,25,'#203eff')}
${row('Scan',33,196,0,30)}${icon('Box',33,196,19)}
${['Clipboard','Shapes','Unplug','Bug','Cable','Send'].map((v,i)=>icon(v,33,263+i*66,25)).join('')}
${icon('Settings',33,1543,26)}
<rect x="78" y="75" width="292" height="59" rx="12" fill="#e2e7f5"/>
${icon('Network',104,105,25)}${icon('X',338,105,24,'#8c9099')}
<text x="131" y="112" font-weight="600" font-size="20">硬件适配</text>
${at(2589,83,BoardKit.hardwareActions())}
<text x="95" y="181" font-size="20" fill="#777">全量拓扑<tspan fill="#aaa"> / </tspan><tspan fill="#191919" font-weight="600" letter-spacing="2">Base Board</tspan></text>
<g clip-path="url(#bounds)"><g id="topology"></g></g>
${at(1033,1444,BoardKit.canvasActions(zoom))}
${icon('XCircle',1704,1557,22,'#f22')}${icon('AlertTriangle',1761,1557,22,'#ff9700')}${icon('Info',1816,1557,22,'#074fff')}
<text font-size="17" fill="#333" y="1563" x="1722">0<tspan x="1779">1</tspan><tspan x="1833">8</tspan><tspan x="1951">HwdefectFind(Mat srclm,Mat desm)　 Ln15,Co22　Tab Size:4　UTF-8　 CRLF　 C++　 Win32</tspan></text>
${icon('Clipboard',2730,1557,20)}${icon('Bell',2762,1557,20)}`
let selected=2,zoom=50,initial=true
const topology=document.querySelector('#topology')
function render(){
  const [type,x,y]=chips[selected]||[]
  topology.innerHTML=at(951,188,board())+
    (type?at(x,y,selection()):'')+
    at(862,249,bus('I2c_1',516))+wire('M1378 249q18 0 18 18v36')+
    at(863,514,bus('I2c_1',870))+
    [1218,1396,1573,1751].map(cx=>wire(`M${cx-18} 514q18 0 18 18v44`)).join('')+
    wire('M1709 665V698Q1709 716 1691 716H1236Q1218 716 1218 734V839M1729 665V765M1750 665V765M1771 665V765')+
    at(862,1038.5,bus('HiSport_1',1063))+wire('M1198 1038.5q18 0 18 18v35','HiSport')+
    at(862,1305.5,bus('HiSport_2',1063))+at(1925,1038.5,port(15))+at(1925,1305.5,port(16))+
    chips.map(([name,cx,cy],i)=>at(cx,cy,`<g data-chip="${i}" role="button" tabindex="0" aria-label="${name}">${chip(name,i!==6)}${i===2?at(41,-10,badge())+(initial?'<path d="M20 24L52 36L37 42L31 58Z" stroke="white" stroke-width="2.5" stroke-linejoin="round" pointer-events="none"/>':''):''}</g>`)).join('')+
    (type?at(x-76,Math.min(y+82,795),panel(type+'_BCUBoard')):'')
}
studio.onclick=e=>{
  initial=false
  const z=e.target.closest('[data-zoom]'),item=e.target.closest('[data-chip]')
  if(z){
    const d=Number(z.dataset.zoom)
    zoom=d?Math.max(25,Math.min(125,zoom+d*5)):50
    topology.style.transform='scale('+zoom/50+')'
    document.querySelector('.zoom').textContent=zoom+'%'
  }else if(item){selected=Number(item.dataset.chip);render()}
  else if(!e.target.closest('.config,[data-command]')&&selected!==-1){selected=-1;render()}
}
studio.onkeydown=e=>{if(e.key==='Escape'){selected=-1;render()}else if(e.key==='Enter'&&e.target.matches('[data-chip]')){selected=Number(e.target.dataset.chip);render()}}
render()
