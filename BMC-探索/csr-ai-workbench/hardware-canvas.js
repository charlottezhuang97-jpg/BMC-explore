/* Hardware-first CSR prototype. Original file data and IdentifyMode are preserved. */
(()=>{'use strict';
const $=s=>document.querySelector(s),db=window.HARDWARE_CASE,esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let file=db.root,mode='inside',trail=[],selected='Anchor',revision=0,proposal=null,undo=[],nodes=[],edges=[],view={x:0,y:0,w:1200,h:800},route='bend';
const bundleApi=window.CsrBundles,expandedGroups=new Set();let groups=new Map(),activeRelation=null;
const groupKey=g=>file+'|'+g.id;
const copies=JSON.parse(JSON.stringify(db.boards));const board=()=>copies[file];
function parents(id){return Object.entries(board().ManagementTopology||{}).filter(([,v])=>['Buses','Chips','Connectors'].some(k=>v?.[k]?.includes(id))).map(([k])=>k)}
function kind(id){if(id==='Anchor')return '板卡 / Anchor';if(id.startsWith('Connector'))return '连接器';if(board().ManagementTopology[id])return /Mux/i.test(id)?'MUX / 通道':'管理总线';return '器件'}
function lineColor(id){return /I2c/i.test(id)?'#9c94e8':/Jtag/i.test(id)?'#80c6a0':/Hisport/i.test(id)?'#73b7da':'#95a6bc'}
function fit(){let w=Math.max(850,...nodes.map(n=>n.x+260)),h=Math.max(460,...nodes.map(n=>n.y+110));view={x:-25,y:-30,w:w+50,h:h+60};applyView()}
function applyView(){$('#graph').setAttribute('viewBox',`${view.x} ${view.y} ${view.w} ${view.h}`);$('#zoom').textContent=Math.round(100*1000/view.w)+'%'}
function build(){
 nodes=[];edges=[];groups=new Map();const b=board(),mt=b.ManagementTopology||{};
 if(mode==='whole'){
  nodes.push({id:'Anchor',x:20,y:20,label:b.Unit?.Name||'根板',sub:b.Unit?.Type||'EXU'});
  Object.keys(b.Objects||{}).filter(k=>k.startsWith('Connector_')).forEach((id,i)=>{
   const refs=bundleApi.references(mt,id).filter(r=>r.key==='Connectors');
   nodes.push({id,x:470+(i%2)*360,y:150+Math.floor(i/2)*118,label:id,sub:`${b.Objects[id].Type||'类型未指定'} · Slot ${b.Objects[id].Slot??'—'}`});
   refs.forEach(ref=>edges.push({from:'Anchor',to:id,label:ref.from,refs:[ref],summary:true}));
  });
 }else{
  let row=0;const visited=new Set();
  function walk(id,depth){
   if(visited.has(id))return;visited.add(id);
   const obj=b.Objects?.[id]||{},node={id,x:depth*340+20,y:row++*110+20,label:id,sub:obj.Address!==undefined?`Address ${obj.Address} · 0x${Number(obj.Address).toString(16).toUpperCase()}`:obj.Channel!==undefined?`Channel ${obj.Channel}`:kind(id)};
   nodes.push(node);
   for(const group of bundleApi.groups(mt,id)){
    if(group.count>1){
     groups.set(group.id,group);
     if(!expandedGroups.has(groupKey(group))){
      nodes.push({id:group.id,bundle:group.id,x:(depth+1)*340+20,y:row++*110+20,label:group.type+' 总线',sub:group.count+' 条真实总线 · 点击 ＋ 展开'});
      edges.push({from:id,to:group.id,label:group.type+' × '+group.count,group:group.id,refs:group.members.map(m=>({from:id,to:m.id,key:'Buses',index:m.index,path:m.path}))});continue;
     }
    }
    for(const member of group.members){edges.push({from:id,to:member.id,label:member.id,group:group.count>1?group.id:null,refs:[{from:id,to:member.id,key:'Buses',index:member.index,path:member.path}]});walk(member.id,depth+1);}
   }
   for(const key of ['Chips','Connectors'])for(const [index,child]of (mt[id]?.[key]||[]).entries()){
    edges.push({from:id,to:child,label:key==='Chips'?'器件挂载':'接口挂载',refs:[{from:id,to:child,key,index,path:bundleApi.pointer('ManagementTopology',id,key,index)}]});walk(child,depth+1);
   }
  }
  walk('Anchor',0);
 }
 draw();
}
function draw(){
 const map=new Map(nodes.map(n=>[n.id,n]));
 $('#graph').innerHTML=edges.map((e,i)=>{
  const a=map.get(e.from),b=map.get(e.to);if(!a||!b)return '';
  const x=a.x+230,y=a.y+40,tx=b.x,ty=b.y+40;
  const m=mode==='whole'?tx-52:x+Math.max(32,(tx-x)*.52),r=Math.min(14,Math.abs(ty-y)/2,Math.abs(tx-m)/2),dir=ty>=y?1:-1;
  const d=route==='curve'?`M${x} ${y}C${m} ${y} ${m} ${ty} ${tx} ${ty}`:Math.abs(ty-y)<1?`M${x} ${y}H${tx}`:`M${x} ${y}H${m-r}Q${m} ${y} ${m} ${y+dir*r}V${ty-dir*r}Q${m} ${ty} ${m+r} ${ty}H${tx}`;
  const text=String(e.label),label=text.length>30?text.slice(0,27)+'…':text,w=Math.min(200,label.length*6.1+18),lx=tx-w-10,ly=ty-24;
  return `<g class="edge-interaction" tabindex="0" role="button" aria-label="查看 ${esc(e.from)} 到 ${esc(e.to)} 的挂载" data-edge="${i}" aria-pressed="${activeRelation?.index===i&&activeRelation?.file===file}"><title>${esc(e.from+' → '+e.to+' · '+e.label)}</title><path class="wire ${[e.from,e.to].includes(selected)||e.group===selected?'focus':''}" d="${d}"/><path class="edge-hit" d="${d}"/><circle class="edge-port" cx="${x}" cy="${y}" r="3"/><circle class="edge-port" cx="${tx}" cy="${ty}" r="3"/><rect class="edge-label-bg" x="${lx}" y="${ly-11}" width="${w}" height="20" rx="10"/><text class="wire-label" x="${lx+w/2}" y="${ly+2}" text-anchor="middle">${esc(label)}</text></g>`;
 }).join('')+nodes.map(n=>`<g class="hw-node ${n.id===selected?'selected':''}" tabindex="0" role="button" aria-label="${esc(n.label)}" data-node="${esc(n.id)}" transform="translate(${n.x},${n.y})"><rect width="230" height="80" rx="12"/><path class="node-symbol" d="M16 19h12v12H16zM19 15v4m6-4v4m-6 12v4m6-4v4m-13-13h4m-4 6h4m12-6h4m-4 6h4"/><text class="kind" x="39" y="28">${esc(n.bundle?'汇聚 · '+groups.get(n.bundle).count+' 条':kind(n.id))}</text><text x="14" y="48">${esc(n.label.length>31?n.label.slice(0,28)+'…':n.label)}</text><text class="caption" x="14" y="67">${esc(n.sub)}</text>${n.bundle?`<g role="button" tabindex="0" aria-label="展开 ${esc(groups.get(n.bundle).type)} 总线" data-toggle-bundle="${esc(n.bundle)}" transform="translate(194,12)"><rect class="bundle-toggle" width="24" height="24" rx="12"/><path class="bundle-plus" d="M7 12h10M12 7v10"/></g>`:''}</g>`).join('');
 $('#scope').textContent=`${board().Unit?.Name||'板卡'} · ${file} · ${mode==='whole'?'板间管理连接':'板内管理拓扑'} · R${revision}`;
 $('#breadcrumbs').innerHTML=`<button data-back="-1">根板</button>${trail.map((t,i)=>`<span>›</span><button data-back="${i}">${esc(t.connector)}</button>`).join('')}<span>› ${esc(board().Unit?.Name||file)}</span>`;inspect();renderRelation();const total=groups.size,collapsed=[...groups.values()].filter(g=>!expandedGroups.has(groupKey(g))).length;$('#bundle-summary').textContent=mode==='inside'?`${total} 个可汇聚分组 · ${collapsed} 个已收起 · 图上 ${nodes.length} 个节点`:'板间视角为经过总线的汇总路径；进入板内可展开总线';$('#collapse-buses').disabled=$('#expand-buses').disabled=mode!=='inside'||total===0;
}
function renderRelation(){
 const panel=$('#edge-inspector'),g=groups.get(selected),edge=activeRelation?.file===file?edges[activeRelation.index]:null;
 if(!g&&!edge){panel.hidden=true;return;}panel.hidden=false;
 const refs=g?g.members.map(m=>({from:g.parent,to:m.id,key:'Buses',index:m.index,path:m.path})):edge.refs;
 const aggregate=refs.length>1,title=aggregate?'总线汇聚 · '+refs.length+' 条':'连线详情';
 const from=g?g.parent:edge.from,to=g?g.type+' 总线分组':edge.to;
 panel.innerHTML=`<div class="edge-detail-head"><h3>${esc(title)}</h3><button id="close-relation" aria-label="关闭连线详情">×</button></div><div class="edge-endpoints"><small>起点</small><strong>${esc(from)}</strong><small>${aggregate?'分组（显示层）':'终点'}</small><strong>${esc(to)}</strong></div><p class="muted">${aggregate?'以下每一条均来自原始 Buses 数组，汇聚不修改 CSR。':edge.summary?'此线汇总展示 Anchor 经总线到 Connector 的路径；原始挂载见下方。':'原始拓扑挂载关系。'}</p><p class="edge-file">${esc(file)} · R${revision}</p>${aggregate?`<button class="bundle-detail-toggle" data-toggle-bundle="${esc(g?.id||edge.group)}">${expandedGroups.has(groupKey(g||groups.get(edge.group)))?'收起此组':'展开独立总线'} · ${refs.length} 条</button>`:''}<div class="bus-members">${refs.map(r=>`<article class="bus-member"><div><strong>${esc(r.to)}</strong><span class="tag">${esc(bundleApi.family(r.key==='Buses'?r.to:r.from))}</span></div><small>${esc(r.from)} → ${esc(r.to)}</small><code>${esc(r.path)}</code><button data-locate-bus="${esc(r.to)}">定位对象</button></article>`).join('')}</div><details class="source-evidence" open><summary>原始字段依据</summary><pre>${esc(refs.map(r=>r.path+' = '+JSON.stringify(board().ManagementTopology[r.from]?.[r.key]?.[r.index])).join('\n'))}</pre></details>`;
}
function locateBus(id){
 if(mode==='whole')mode='inside';
 // Open only the ancestor bus groups needed to reveal the target.
 const seen=new Set();function reveal(target){if(seen.has(target))return;seen.add(target);for(const r of bundleApi.references(board().ManagementTopology,target)){for(const g of bundleApi.groups(board().ManagementTopology,r.from))if(g.members.some(m=>m.id===target)&&g.count>1)expandedGroups.add(groupKey(g));reveal(r.from);}}
 reveal(id);selected=id;activeRelation=null;proposal=null;build();
 const n=nodes.find(n=>n.id===id);if(n){view.w=Math.min(view.w,1000);const rect=$('#viewport').getBoundingClientRect();view.h=view.w*rect.height/Math.max(1,rect.width);view.x=n.x+115-view.w/2;view.y=n.y+40-view.h/2;applyView();$('#hint').textContent='已定位 '+id+' · '+file;}
}
function inspect(){if(groups.has(selected)){const g=groups.get(selected);$('#selection').innerHTML=`<h3>${esc(g.type)} 总线分组</h3><p class="muted">${g.count} 条 · 挂载于 ${esc(g.parent)}</p>`;$('#properties').innerHTML='';$('#candidates').hidden=true;renderProposal();return;}const obj=board().Objects?.[selected]||{},ps=parents(selected);$('#selection').innerHTML=`<h3>${esc(selected)}</h3><small>${esc(kind(selected))} · ${esc(file)}</small><p class="muted">挂载：${esc(ps.join(' / ')||'本板根节点')}</p>`;$('#properties').innerHTML=`<h3>源字段</h3><code>${esc(board().ManagementTopology[selected]?'ManagementTopology.'+selected:'Objects.'+selected)}</code><pre>${esc(JSON.stringify(selected==='Anchor'?board().ManagementTopology.Anchor:board().ManagementTopology[selected]?{ManagementTopology:board().ManagementTopology[selected],Objects:obj}:obj,null,2))}</pre>${typeof obj.Address==='number'?'<label>预览器件地址修改（十进制）<input id="address" type="number" min="0" step="1" value="'+obj.Address+'"></label><button id="preview">预览差异</button>':''}`;
 const c=$('#candidates');c.hidden=!selected.startsWith('Connector_');if(!c.hidden){const expected=[obj.Bom,obj.Id,obj.AuxId].filter(Boolean).join('_')+'.sr',candidates=Object.keys(db.boards).filter(f=>f!==file&&obj.Bom&&f.startsWith(String(obj.Bom)+'_'));c.innerHTML=`<h3>展开下游板卡</h3><div class="notice">IdentifyMode ${esc(obj.IdentifyMode??'未指定')} · ${obj.IdentifyMode===2?'按标识匹配文件':'需要手动选择板卡文件'}<br>预期文件：${esc(expected)}</div>${candidates.length?'<p class="muted">以下仅按 BOM 筛选候选，请核对板卡版本：</p>'+candidates.map(f=>`<button class="candidate" data-file="${esc(f)}">${esc(db.boards[f].Unit?.Name||db.boards[f].Unit?.Type||'板卡')}<br>${esc(f)}</button>`).join(''):'<p class="muted">仓库快照无对应硬件候选，连接保持未解析。</p>'}`;}
 $('#hint').textContent=mode==='whole'?'选择连接器 → 核对候选文件 → 展开板卡':'选择器件 → 查看来源 → 围绕当前对象讨论';renderProposal();}
function renderProposal(){const p=$('#proposal');p.hidden=!proposal;if(proposal)p.innerHTML=`<h3>地址修改 · 候选差异</h3><p>${esc(proposal.id)}</p><p class="diff">Address ${proposal.before} → ${proposal.after}</p><small>仅修改本地工作副本；尚未执行地址冲突与设备验证。</small><div class="actions"><button class="primary" id="apply">确认应用</button><button id="cancel">放弃</button></div>`}
function open(f){trail.push({file,connector:selected,mode,view:{...view}});file=f;mode='inside';selected='Anchor';proposal=null;activeRelation=null;build();fit();$('#messages').innerHTML='<p class="muted">上下文已切换至 '+esc(file)+'。所选文件由用户明确选择。</p>'}
function toggleBundle(id){const g=groups.get(id);if(!g)return;const key=groupKey(g);if(expandedGroups.has(key))expandedGroups.delete(key);else expandedGroups.add(key);selected=g.id;activeRelation=null;build();}
$('#graph').addEventListener('click',e=>{
 const toggle=e.target.closest('[data-toggle-bundle]');if(toggle){toggleBundle(toggle.dataset.toggleBundle);return;}
 const edge=e.target.closest('[data-edge]');if(edge){const index=Number(edge.dataset.edge),relation=edges[index];selected=relation.to;proposal=null;activeRelation={index,file};draw();return;}
 const g=e.target.closest('[data-node]');if(!g)return;selected=g.dataset.node;proposal=null;activeRelation=null;draw();
});
$('#graph').addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&e.target.closest('[data-toggle-bundle],[data-node],[data-edge]')){e.preventDefault();e.target.closest('[data-toggle-bundle],[data-node],[data-edge]').dispatchEvent(new MouseEvent('click',{bubbles:true}))}});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.file)open(b.dataset.file);if(b.dataset.toggleBundle){toggleBundle(b.dataset.toggleBundle);return;}if(b.dataset.locateBus){locateBus(b.dataset.locateBus);return;}if(b.id==='close-relation'){activeRelation=null;if(groups.has(selected))selected=groups.get(selected).parent;draw();return;}if(b.dataset.back!==undefined){const i=Number(b.dataset.back);if(i===-1){file=db.root;trail=[];mode='whole';selected='Anchor';activeRelation=null;build();fit()}else{const t=trail[i];if(t){file=t.file;activeRelation=null;selected=t.connector;mode=t.mode;trail=trail.slice(0,i);build();view=t.view;applyView()}}proposal=null;renderProposal()}
if(b.id==='preview'){const value=Number($('#address').value);if(!Number.isSafeInteger(value)||value<0||$('#address').value===''){alert('请输入非负整数地址');return}const old=board().Objects[selected].Address;if(value===old)return;proposal={file,id:selected,before:old,after:value};renderProposal();$('#hint').textContent=`候选：${selected} Address ${old} → ${value}，尚未应用`;const node=$('#graph').querySelector(`[data-node="${CSS.escape(selected)}"] .caption`);if(node)node.textContent=`Address ${old} → ${value} · 待确认`;}
if(b.id==='apply'&&proposal){undo.push({...proposal});copies[proposal.file].Objects[proposal.id].Address=proposal.after;proposal=null;revision++;$('#version').innerHTML=`工作副本 R${revision} <button id="undo">撤销最近修改</button>`;draw()}
if(b.id==='cancel'){proposal=null;draw()}if(b.id==='undo'&&undo.length){const p=undo.pop();copies[p.file].Objects[p.id].Address=p.before;revision++;proposal=null;$('#version').innerHTML=`工作副本 R${revision}${undo.length?' <button id="undo">撤销最近修改</button>':''}`;draw()}});
$('#whole').onclick=()=>{mode='whole';selected='Anchor';activeRelation=null;build();fit()};$('#inside').onclick=()=>{mode='inside';selected='Anchor';activeRelation=null;build();fit()};$('#collapse-buses').onclick=()=>{for(const key of [...expandedGroups])if(key.startsWith(file+'|'))expandedGroups.delete(key);selected='Anchor';activeRelation=null;build()};
$('#expand-buses').onclick=()=>{for(const parent of Object.keys(board().ManagementTopology))for(const g of bundleApi.groups(board().ManagementTopology,parent))if(g.count>1)expandedGroups.add(groupKey(g));selected='Anchor';activeRelation=null;build()};
$('#fit').onclick=fit;$('#routing').onchange=e=>{route=e.target.value;draw()};for(const [id,s]of [['zoomin',.8],['zoomout',1.25]])$('#'+id).onclick=()=>{const cx=view.x+view.w/2,cy=view.y+view.h/2;view.w*=s;view.h*=s;view.x=cx-view.w/2;view.y=cy-view.h/2;applyView()};
$('#ask').onsubmit=e=>{e.preventDefault();const q=$('#question').value.trim();if(!q)return;const ps=parents(selected),obj=board().Objects?.[selected]||{};$('#messages').innerHTML=`<p><strong>你 · ${esc(selected)}</strong><br>${esc(q)}</p><p class="notice">CSR 字段解释<br>${esc(selected)} ${ps.length?'挂载于 '+esc(ps.join(' / ')):'是当前板卡根节点'}。${obj.Address!==undefined?'Address 原值为 '+esc(obj.Address)+'。':''}${selected.startsWith('Connector_')?'展开下游需要核对 IdentifyMode 和板卡文件。':'详细属性见上方源字段。'}<br><small>依据：${esc(file)} / ManagementTopology${ps.length?'.'+esc(ps[0]):'.Anchor'} · R${revision}</small></p>`;$('#question').value=''};
let drag=null;$('#graph').addEventListener('pointerdown',e=>{if(e.target.closest('[data-node],[data-edge],[data-toggle-bundle]'))return;drag={x:e.clientX,y:e.clientY,v:{...view}};e.currentTarget.setPointerCapture(e.pointerId)});$('#graph').addEventListener('pointermove',e=>{if(!drag)return;const r=e.currentTarget.getBoundingClientRect(),scale=Math.max(view.w/r.width,view.h/r.height);view.x=drag.v.x-(e.clientX-drag.x)*scale;view.y=drag.v.y-(e.clientY-drag.y)*scale;applyView()});$('#graph').addEventListener('pointerup',()=>drag=null);$('#graph').addEventListener('pointercancel',()=>drag=null);build();fit();
})();
