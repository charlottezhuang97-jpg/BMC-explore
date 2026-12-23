/* openUBMC Studio Q2 Schematic Topology Engine
 * Horizontal colored bus rails, IC chip schematic icons with MUX channel pins,
 * white board silhouettes, right-edge connectors, and zero-crossing inter-board traces.
 * Original CSR data and IdentifyMode are preserved without mutation. */
(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const db = window.HARDWARE_CASE;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const trimMid = (s, max) => {
    const str = String(s ?? '');
    if (str.length <= max) return str;
    const tail = Math.min(7, Math.floor((max - 1) / 2));
    return str.slice(0, max - tail - 1) + '…' + str.slice(-tail);
  };

  let file = db.root;
  let mode = 'whole';
  let trail = [];
  let selected = 'Anchor';
  let revision = 0;
  let proposal = null;
  let undo = [], redo = [];
  let nodes = [];
  let edges = [];
  let boards = [];
  let view = { x: 0, y: 0, w: 1200, h: 760 };
  let route = 'bend';
  let assistantStep = null;
  let inspectingChip = false;

  const bundleApi = window.CsrBundles;
  const expandedGroups = new Set();
  let groups = new Map();
  let activeRelation = null;
  const draftBoards=[];
  const assignedBoards=new Map();
  const suggestedLinks=[];
  let suggested=null;

  const groupKey = g => file + '|' + g.id;
  const copies = JSON.parse(JSON.stringify(db.boards));
  const board = () => copies[file];

  /* Official openUBMC Studio Q2 Bus Color Palette */
  const BUS_COLORS = {
    i2c:     '#eb94f2', // Orchid pink-purple (I2c_*)
    hisport: '#8986fa', // Periwinkle indigo (HiSport_*)
    jtag:    '#5cb860', // Fresh leaf green (Jtag_*)
    smbus:   '#29b6f6', // Sky cyan (LocalBus / SMBus)
    inter:   '#94a3b8'  // Cool architectural grey (Inter-board cables)
  };

  function busFamilyKey(labelOrId) {
    const s = String(labelOrId || '');
    if (/i2c|i²c/i.test(s)) return 'i2c';
    if (/hisport/i.test(s)) return 'hisport';
    if (/jtag/i.test(s)) return 'jtag';
    if (/smbus|localbus/i.test(s)) return 'smbus';
    return 'i2c';
  }

  function busColor(labelOrId) {
    return BUS_COLORS[busFamilyKey(labelOrId)] || BUS_COLORS.i2c;
  }

  function chipShortCode(id) {
    if (/pca9545/i.test(id)) return 'PCA9545';
    if (/pca9548/i.test(id)) return 'PCA9548';
    if (/pca9555/i.test(id)) return 'PCA9555';
    if (/mux/i.test(id)) return 'MUX';
    if (/eeprom/i.test(id)) return 'Eeprom';
    if (/smc/i.test(id)) return 'SMC';
    if (/cpld/i.test(id)) return 'CPLD';
    if (/lm75/i.test(id)) return 'LM75';
    if (/vrd/i.test(id)) return 'VRD';
    if (/ina/i.test(id)) return 'INA';
    if (/usb/i.test(id)) return 'USB';
    if (/ps|power/i.test(id)) return 'PSU';
    if (/fan/i.test(id)) return 'FAN';
    const part = id.split('_')[0] || id;
    return part.length > 7 ? part.slice(0, 7) : part;
  }

  function hasCandidates(id) {
    if (!id.startsWith('Connector_')) return false;
    const obj = board().Objects?.[id];
    if (!obj?.Bom) return false;
    return Object.keys(db.boards).some(f => f !== file && f.startsWith(String(obj.Bom) + '_'));
  }

  function parents(id) {
    return Object.entries(board().ManagementTopology || {})
      .filter(([, v]) => ['Buses', 'Chips', 'Connectors'].some(k => v?.[k]?.includes(id)))
      .map(([k]) => k);
  }

  function kind(id) {
    if (id === 'Anchor') return '板卡 / Anchor';
    if (id.startsWith('Connector')) return '连接器 · Connector';
    if (board().ManagementTopology[id]) return /Mux/i.test(id) ? 'MUX / 通道复用器' : '管理总线';
    return '板内器件';
  }

  function fit() {
    const rects = [
      ...boards.map(b => ({ x1: b.x - 42, y1: b.y - 46, x2: b.x + b.w + 150, y2: b.y + b.h + 24 })),
      ...nodes.map(n => ({ x1: n.x - 24, y1: n.y - 24, x2: n.x + (n.w || 96) + 24, y2: n.y + (n.h || 72) + 28 }))
    ];
    if (!rects.length) return;
    const minX = Math.min(...rects.map(r => r.x1));
    const minY = Math.min(...rects.map(r => r.y1));
    const maxX = Math.max(...rects.map(r => r.x2));
    const maxY = Math.max(...rects.map(r => r.y2));
    const spanX = Math.max(560, maxX - minX);
    const spanY = Math.max(360, maxY - minY);
    const padX = Math.max(70, spanX * 0.08);
    const padTop = Math.max(126, spanY * 0.16);
    const padBottom = Math.max(118, spanY * 0.15);
    const contentW = spanX + padX * 2;
    const contentH = spanY + padTop + padBottom;
    const rect = $('#viewport').getBoundingClientRect();
    const aspect = rect.width > 0 && rect.height > 0 ? rect.width / rect.height : 1.5;

    let w = contentW;
    let h = contentH;
    if (w / h < aspect) w = h * aspect;
    else h = w / aspect;

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2 + (padBottom - padTop) * 0.42;
    view = { x: cx - w / 2, y: cy - h / 2, w, h };
    applyView();
  }

  function readableView(target) {
    const r=$('#viewport').getBoundingClientRect();
    if(r.width<1||r.height<1)return;
    const n=target&&nodes.find(n=>n.id===target);
    const b=boards[0];
    const scale=mode==='whole'?Math.max(.73,Math.min(.95,r.width/855)):.95;
    const width=r.width/scale,height=r.height/scale;
    view={x:n?n.x-70:(b?.x||70)-55,y:n?n.y-135:(b?.y||72)-44-98/scale,w:width,h:height};
    applyView();
  }

  function applyView() {
    $('#graph').setAttribute('viewBox', `${view.x.toFixed(1)} ${view.y.toFixed(1)} ${view.w.toFixed(1)} ${view.h.toFixed(1)}`);
    $('#zoom').textContent = Math.max(15, Math.min(400, Math.round((100 * $('#viewport').getBoundingClientRect().width) / view.w))) + '%';
    $('.kit-dock .zoom').textContent=$('#zoom').textContent;
  }

  /* ================================================================
     Build Schematic Layout (inside board rails vs whole inter-board)
     ================================================================ */
  function build() {
    nodes = [];
    edges = [];
    boards = [];
    groups = new Map();
    const b = board();
    const mt = b.ManagementTopology || {};
    const boardTitle = b.Unit?.Name || file.replace(/\.sr$/, '');

    if (mode === 'whole') {
      buildWholeSchematic(b, mt, boardTitle);
    } else {
      buildInsideSchematic(b, mt, boardTitle);
    }
    draw();
  }

  function buildWholeSchematic(b, mt, boardTitle) {
    const connectors = Object.keys(b.Objects || {})
      .filter(k => k.startsWith('Connector_'))
      .map(id => {
        const refs = bundleApi.references(mt, id).filter(r => r.key === 'Connectors');
        const primaryBus = refs[0]?.from || 'I2c_1';
        return { id, refs, primaryBus };
      })
      .sort((a, c) => a.primaryBus.localeCompare(c.primaryBus, undefined, { numeric: true }) || a.id.localeCompare(c.id));

    const rootX=70, rootY=80, rootW=310;
    const rowStep=94, rootH=connectors.length*rowStep+80;
    boards.push({id:'Anchor',x:rootX,y:rootY,w:rootW,h:rootH,title:boardTitle});
    nodes.push({id:'Anchor',kind:'board-anchor',x:rootX+60,y:rootY-38,w:190,h:26,label:boardTitle,sub:'当前整机根板卡'});
    connectors.forEach(({id,refs,primaryBus},i)=>{
      const obj=b.Objects[id]||{};
      const candidates=Object.keys(db.boards).filter(f=>f!==file&&obj.Bom&&f.startsWith(String(obj.Bom)+'_'));
      const resolved=assignedBoards.get(id)||(candidates.length===1?candidates[0]:null);
      const downstream=resolved?copies[resolved]:null;
      const x=590+(i%3)*330,y=70+Math.floor(i/3)*330;
      const railY=rootY+45+i*rowStep, color=busColor(primaryBus);
      nodes.push({id:'@rail:'+i,alias:primaryBus,kind:'bus-pill',x:rootX+16,y:railY-12,w:110,h:24,label:primaryBus,color,portX:rootX-18,railEndX:rootX+rootW});
      const chipIds=(mt[primaryBus]?.Chips||[]).slice(0,2);
      chipIds.forEach((cid,j)=>nodes.push({id:cid,kind:'chip',x:rootX+160+j*76,y:railY+20,w:50,h:38,code:chipShortCode(cid),label:cid,sub:'',color}));
      nodes.push({id,kind:'mini-board',x,y,w:250,h:260,label:downstream?.Unit?.Name||id.replace('Connector_',''),sub:resolved?'点击进入板内拓扑':candidates.length?'点击选择硬件版本':'暂无对应板卡文件',hasCand:candidates.length>0,color,previewFile:resolved});
      edges.push({from:'Anchor',to:id,label:assignedBoards.has(id)?'建议连接 · '+primaryBus:primaryBus,refs,summary:true,isInter:true,suggestion:assignedBoards.has(id),color:assignedBoards.has(id)?'#6d5bef':BUS_COLORS.inter,sx:rootX+rootW+5,sy:railY,tx:x,ty:y+80});
    });
    draftBoards.filter(d=>!d.connected).forEach((d,i)=>{
      const x=590+(i%3)*330,y=70+(Math.ceil(connectors.length/3)+Math.floor(i/3))*330;
      nodes.push({id:d.id,kind:'mini-board',x,y,w:250,h:260,label:copies[d.file].Unit?.Name||'待连接板卡',sub:'已添加 · 待连接',previewFile:d.file,hasCand:true,color:BUS_COLORS.inter});
      if(suggested?.board===d.id){
        const ci=connectors.findIndex(c=>c.id===suggested.connector);
        edges.push({from:'Anchor',to:d.id,label:'建议连线 · 待确认',refs:[],isInter:true,suggestion:true,color:'#4369ef',sx:rootX+rootW+5,sy:rootY+45+ci*rowStep,tx:x,ty:y+80});
      }
    });

  }

  function buildInsideSchematic(b, mt, boardTitle) {
    const boardX = 88;
    const boardY = 72;
    const chipStartX = boardX + 188;
    const chipStepX = 142;

    // Collect top-level bus lanes under Anchor (respecting bundle collapse/expand)
    const lanes = [];
    for (const group of bundleApi.groups(mt, 'Anchor')) {
      if (group.count > 1) {
        groups.set(group.id, group);
        if (!expandedGroups.has(groupKey(group))) {
          lanes.push({ type: 'bundle', group });
          continue;
        }
      }
      for (const member of group.members) {
        lanes.push({ type: 'bus', member, group: group.count > 1 ? group : null });
      }
    }

    // Measure max horizontal chips to size the white board silhouette cleanly
    let maxRowSlots = 3;
    for (const lane of lanes) {
      if (lane.type === 'bus') {
        const rec = mt[lane.member.id] || {};
        const chipCount = (rec.Chips?.length || 0) + (rec.Buses?.length || 0);
        if (chipCount > maxRowSlots) maxRowSlots = chipCount;
        // Also check sub-children of MUX/nested buses
        for (const subBus of rec.Buses || []) {
          const subRec = mt[subBus] || {};
          const subCount = (subRec.Chips?.length || 0) + (subRec.Connectors?.length || 0) + (subRec.Buses?.length || 0);
          if (subCount > maxRowSlots) maxRowSlots = subCount;
        }
      }
    }
    const boardW = Math.max(780, 210 + maxRowSlots * chipStepX + 56);
    const boardRight = boardX + boardW;

    let cursorY = boardY + 42;
    const placedNodes = new Set(['Anchor']);

    // Clickable board title pill (selects Anchor)
    nodes.push({
      id: 'Anchor',
      kind: 'board-anchor',
      x: boardX + boardW / 2 - 84,
      y: boardY - 34,
      w: 168,
      h: 26,
      label: boardTitle,
      sub: '板卡根节点'
    });

    for (const lane of lanes) {
      if (lane.type === 'bundle') {
        const g = lane.group;
        const color = busColor(g.type);
        const railY = cursorY;
        const label = `${g.type} · ${g.count} 条`;
        const pillW = Math.max(138, label.length * 8.2 + 54);

        nodes.push({
          id: g.id,
          bundle: g.id,
          kind: 'bus-bundle',
          x: boardX + 20,
          y: railY - 13,
          w: pillW,
          h: 26,
          label,
          color,
          portX: boardX - 18,
          railY,
          railEndX: boardRight - 36
        });

        edges.push({
          from: 'Anchor',
          to: g.id,
          label: `${g.type} × ${g.count}`,
          group: g.id,
          refs: g.members.map(m => ({ from: 'Anchor', to: m.id, key: 'Buses', index: m.index, path: m.path })),
          kind: 'rail',
          color,
          sx: boardX - 14,
          sy: railY,
          tx: boardRight - 36,
          ty: railY,
          isBundle: true
        });

        cursorY += 68;
        continue;
      }

      // Expanded real Bus lane
      const busId = lane.member.id;
      const color = busColor(busId);
      const rec = mt[busId] || {};
      const subBuses = rec.Buses || [];
      const chips = rec.Chips || [];
      const connectors = rec.Connectors || [];
      const railY = cursorY;
      const pillLabel = trimMid(busId, 18);
      const pillW = Math.min(160, Math.max(84, pillLabel.length * 7.2 + 34));

      // Compute rightmost x reached by this bus rail
      const inlineItems = [
        ...chips.map((id, idx) => ({ id, key: 'Chips', index: idx, isMux: /mux/i.test(id) })),
        ...subBuses.map((id, idx) => ({ id, key: 'Buses', index: idx, isMux: true }))
      ];
      const lastItemCX = inlineItems.length
        ? chipStartX + (inlineItems.length - 1) * chipStepX + 32
        : boardX + 20 + pillW + 80;
      const railEndX = connectors.length ? boardRight : Math.max(lastItemCX + 18, boardX + 20 + pillW + 64);

      nodes.push({
        id: busId,
        kind: 'bus-pill',
        x: boardX + 20,
        y: railY - 12,
        w: pillW,
        h: 24,
        label: pillLabel,
        color,
        portX: boardX - 18,
        railY,
        railEndX
      });
      placedNodes.add(busId);

      // Anchor -> Bus main horizontal rail edge
      edges.push({
        from: 'Anchor',
        to: busId,
        label: busId,
        group: lane.group ? lane.group.id : null,
        refs: [{ from: 'Anchor', to: busId, key: 'Buses', index: lane.member.index, path: lane.member.path }],
        kind: 'rail',
        color,
        sx: boardX - 14,
        sy: railY,
        tx: railEndX,
        ty: railY
      });

      let laneBottomY = railY + 34;

      // Place IC Chips & MUXes cleanly BELOW the horizontal bus rail
      inlineItems.forEach((item, idx) => {
        const cx = chipStartX + idx * chipStepX + 32;
        const chipY = railY + 38;
        const obj = b.Objects?.[item.id] || {};
        const subRec = mt[item.id] || {};
        const muxChildren = [
          ...(subRec.Buses || []).map((c, ci) => ({ id: c, key: 'Buses', index: ci })),
          ...(subRec.Chips || []).map((c, ci) => ({ id: c, key: 'Chips', index: ci })),
          ...(subRec.Connectors || []).map((c, ci) => ({ id: c, key: 'Connectors', index: ci }))
        ];

        const subText = obj.Address !== undefined
          ? `0x${Number(obj.Address).toString(16).toUpperCase()} (${obj.Address})`
          : obj.Channel !== undefined
            ? `CH ${obj.Channel}`
            : muxChildren.length
              ? `${muxChildren.length} 路下挂`
              : '';

        if (!placedNodes.has(item.id)) {
          nodes.push({
            id: item.id,
            kind: 'chip',
            x: cx - 32,
            y: chipY,
            w: 64,
            h: 52,
            code: chipShortCode(item.id),
            label: item.id,
            sub: subText,
            color,
            muxPins: muxChildren.length ? Math.min(8, muxChildren.length) : 0
          });
          placedNodes.add(item.id);
        }

        // Downward rounded drop-tap from bus rail into top center of IC chip
        edges.push({
          from: busId,
          to: item.id,
          label: item.key === 'Chips' ? '器件挂载' : '总线级联',
          refs: [{ from: busId, to: item.id, key: item.key, index: item.index, path: bundleApi.pointer('ManagementTopology', busId, item.key, item.index) }],
          kind: 'drop',
          color,
          sx: cx,
          sy: railY,
          tx: cx,
          ty: chipY - 5
        });

        laneBottomY = Math.max(laneBottomY, chipY + 86);

        // If this MUX / nested bus has downstream children, branch down from its numbered bottom pins!
        if (muxChildren.length) {
          const subY = chipY + 114;
          const totalSubW = (muxChildren.length - 1) * chipStepX;
          const subStartCX = Math.max(boardX + 96, Math.min(boardRight - 96 - totalSubW, cx - totalSubW / 2));

          muxChildren.forEach((child, cIdx) => {
            const pinCount = Math.min(8, muxChildren.length);
            const pinX = (cx - 24) + ((cIdx % pinCount) + 0.5) * (48 / pinCount);
            const pinY = chipY + 49;

            if (child.key === 'Connectors') {
              const connY = subY + cIdx * 32;
              if (!placedNodes.has(child.id)) {
                const cObj = b.Objects?.[child.id] || {};
                nodes.push({
                  id: child.id,
                  kind: 'edge-connector',
                  x: boardRight - 6,
                  y: connY - 9,
                  w: 12,
                  h: 18,
                  label: child.id,
                  sub: `Slot ${cObj.Slot ?? '—'}`,
                  hasCand: hasCandidates(child.id),
                  color
                });
                placedNodes.add(child.id);
              }
              edges.push({
                from: item.id,
                to: child.id,
                label: '接口挂载',
                refs: [{ from: item.id, to: child.id, key: child.key, index: child.index, path: bundleApi.pointer('ManagementTopology', item.id, child.key, child.index) }],
                kind: 'mux-to-edge',
                color,
                sx: pinX,
                sy: pinY,
                tx: boardRight - 6,
                ty: connY
              });
              laneBottomY = Math.max(laneBottomY, connY + 34);
            } else {
              const childCX = subStartCX + cIdx * chipStepX;
              const cObj = b.Objects?.[child.id] || {};
              const cSub = cObj.Address !== undefined
                ? `0x${Number(cObj.Address).toString(16).toUpperCase()}`
                : cObj.Channel !== undefined
                  ? `CH ${cObj.Channel}`
                  : '';
              if (!placedNodes.has(child.id)) {
                nodes.push({
                  id: child.id,
                  kind: 'chip',
                  x: childCX - 32,
                  y: subY,
                  w: 64,
                  h: 52,
                  code: chipShortCode(child.id),
                  label: child.id,
                  sub: cSub,
                  color,
                  muxPins: 0
                });
                placedNodes.add(child.id);
              }
              edges.push({
                from: item.id,
                to: child.id,
                label: child.key === 'Chips' ? '器件挂载' : '通道挂载',
                refs: [{ from: item.id, to: child.id, key: child.key, index: child.index, path: bundleApi.pointer('ManagementTopology', item.id, child.key, child.index) }],
                kind: 'mux-drop',
                color,
                sx: pinX,
                sy: pinY,
                tx: childCX,
                ty: subY - 5,
                midY: pinY + 18 + (cIdx % 3) * 8
              });
              laneBottomY = Math.max(laneBottomY, subY + 86);
            }
          });
        }
      });

      // Right-Edge Board Connectors attached directly to this bus
      connectors.forEach((connId, cIdx) => {
        const connY = railY + cIdx * 34;
        const cObj = b.Objects?.[connId] || {};
        if (!placedNodes.has(connId)) {
          nodes.push({
            id: connId,
            kind: 'edge-connector',
            x: boardRight - 6,
            y: connY - 9,
            w: 12,
            h: 18,
            label: connId,
            sub: `Slot ${cObj.Slot ?? '—'}`,
            hasCand: hasCandidates(connId),
            color
          });
          placedNodes.add(connId);
        }
        edges.push({
          from: busId,
          to: connId,
          label: '接口挂载',
          refs: [{ from: busId, to: connId, key: 'Connectors', index: cIdx, path: bundleApi.pointer('ManagementTopology', busId, 'Connectors', cIdx) }],
          kind: cIdx === 0 ? 'rail-end' : 'rail-branch-end',
          color,
          sx: boardRight - 42,
          sy: railY,
          tx: boardRight - 6,
          ty: connY
        });
        laneBottomY = Math.max(laneBottomY, connY + 36);
      });

      cursorY = laneBottomY + 100;
    }

    boards.push({
      id: 'Anchor',
      x: boardX,
      y: boardY,
      w: boardW,
      h: Math.max(850, cursorY - boardY + 36),
      title: boardTitle
    });
  }

  /* Compute full ancestor + descendant focus sets */
  function computeFocus(nodeMap) {
    const activeEdgeIdx = activeRelation?.file === file ? activeRelation.index : null;
    const hasSelectedNode = Boolean(selected && selected !== 'Anchor' && nodeMap.has(selected));
    const hasSpecificFocus = activeEdgeIdx !== null || hasSelectedNode;
    const focusNodes = new Set();
    const focusEdges = new Set();

    if (!hasSpecificFocus) return { hasFocus: false, focusNodes, focusEdges };

    const parentEdges = new Map();
    const childEdges = new Map();
    edges.forEach((e, idx) => {
      if (!parentEdges.has(e.to)) parentEdges.set(e.to, []);
      parentEdges.get(e.to).push(idx);
      if (!childEdges.has(e.from)) childEdges.set(e.from, []);
      childEdges.get(e.from).push(idx);
    });

    function traceUp(id) {
      focusNodes.add(id);
      for (const idx of parentEdges.get(id) || []) {
        if (focusEdges.has(idx)) continue;
        focusEdges.add(idx);
        traceUp(edges[idx].from);
      }
    }
    function traceDown(id) {
      focusNodes.add(id);
      for (const idx of childEdges.get(id) || []) {
        if (focusEdges.has(idx)) continue;
        focusEdges.add(idx);
        traceDown(edges[idx].to);
      }
    }

    if (activeEdgeIdx !== null && edges[activeEdgeIdx]) {
      focusEdges.add(activeEdgeIdx);
      traceUp(edges[activeEdgeIdx].from);
      traceDown(edges[activeEdgeIdx].to);
    } else if (selected) {
      traceUp(selected);
      traceDown(selected);
    }
    return { hasFocus: true, focusNodes, focusEdges };
  }

  /* Build SVG Path string for each schematic wire type */
  function edgePath(e) {
    const { sx, sy, tx, ty } = e;
    if (e.kind === 'rail') {
      return `M${sx} ${sy} H${tx}`;
    }
    if (e.kind === 'drop') {
      const r = 10;
      if (route === 'curve') {
        return `M${sx - 18} ${sy} C${sx} ${sy} ${sx} ${sy + 14} ${sx} ${ty}`;
      }
      return `M${sx - r} ${sy} Q${sx} ${sy} ${sx} ${sy + r} V${ty}`;
    }
    if (e.kind === 'mux-drop') {
      if (route === 'curve') {
        const my = (sy + ty) / 2;
        return `M${sx} ${sy} C${sx} ${my} ${tx} ${my} ${tx} ${ty}`;
      }
      if (Math.abs(tx - sx) < 1.5) return `M${sx} ${sy} V${ty}`;
      const my = e.midY ?? Math.round((sy + ty) / 2);
      const dir = tx >= sx ? 1 : -1;
      const r = Math.min(8, Math.abs(tx - sx) / 2, Math.abs(my - sy) / 2, Math.abs(ty - my) / 2);
      return `M${sx} ${sy} V${my - r} Q${sx} ${my} ${sx + dir * r} ${my} H${tx - dir * r} Q${tx} ${my} ${tx} ${my + r} V${ty}`;
    }
    if (e.kind === 'mux-to-edge' || e.kind === 'rail-branch-end') {
      if (Math.abs(ty - sy) < 1) return `M${sx} ${sy} H${tx}`;
      const r = Math.min(9, Math.abs(ty - sy) / 2, Math.max(2, (tx - sx) / 2));
      const dir = ty >= sy ? 1 : -1;
      return `M${sx} ${sy} V${ty - dir * r} Q${sx} ${ty} ${sx + r} ${ty} H${tx}`;
    }
    if (e.isInter) {
      if (route === 'curve') {
        const dx = Math.max(40, tx - sx);
        return `M${sx} ${sy} C${sx + dx * 0.45} ${sy} ${tx - dx * 0.45} ${ty} ${tx} ${ty}`;
      }
      if (Math.abs(ty - sy) < 1) return `M${sx} ${sy} H${tx}`;
      const m = Math.round((sx + tx) / 2);
      const dir = ty >= sy ? 1 : -1;
      const r = Math.min(10, Math.abs(ty - sy) / 2, Math.abs(m - sx) / 2);
      return `M${sx} ${sy} H${m - r} Q${m} ${sy} ${m} ${sy + dir * r} V${ty - dir * r} Q${m} ${ty} ${m + r} ${ty} H${tx}`;
    }
    return `M${sx} ${sy} H${tx}`;
  }

  /* Render selection bounding box with 4 corner handles (Image 1 exact style!) */
  function selectionBoxMarkup(x, y, w, h) {
    const hs = 5;
    return `
      <rect class="select-frame" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>
      <rect class="select-handle" x="${x - hs / 2}" y="${y - hs / 2}" width="${hs}" height="${hs}" rx="1"/>
      <rect class="select-handle" x="${x + w - hs / 2}" y="${y - hs / 2}" width="${hs}" height="${hs}" rx="1"/>
      <rect class="select-handle" x="${x - hs / 2}" y="${y + h - hs / 2}" width="${hs}" height="${hs}" rx="1"/>
      <rect class="select-handle" x="${x + w - hs / 2}" y="${y + h - hs / 2}" width="${hs}" height="${hs}" rx="1"/>`;
  }

  const K = window.BoardKit;
  $('#kit-hardware').innerHTML=K.hardwareActions();
  $('#kit-tools').innerHTML=K.toolbar();
  $('#kit-scale').innerHTML=K.zoomControl();

  // Use a known package outline for families without a dedicated drawing.
  function packageAt(code,x,y,scale,terminal=true) {
    const shape = ['SMC','CPLD','PCA9545','Eeprom','VRD'].includes(code) ? code
      : /^PCA|MUX/.test(code) ? 'PCA9545' : 'VRD';
    return K.at(x,y,`<g transform="scale(${scale})">${K.chip(shape,terminal,code)}</g>`);
  }

  function draw() {
    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    const { hasFocus, focusNodes, focusEdges } = computeFocus(nodeMap);

    const defs = `
      <defs>
        <filter id="board-shadow" x="-8%" y="-8%" width="116%" height="118%">
          <feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#0f172a" flood-opacity="0.06"/>
          <feDropShadow dx="0" dy="1.5" stdDeviation="2.5" flood-color="#0f172a" flood-opacity="0.035"/>
        </filter>
        <filter id="pill-shadow" x="-14%" y="-25%" width="128%" height="170%">
          <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#0f172a" flood-opacity="0.10"/>
        </filter>
        <filter id="pill-shadow-strong" x="-18%" y="-30%" width="136%" height="180%">
          <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#0f172a" flood-opacity="0.18"/>
        </filter>
      </defs>`;

    // 1. White Board Silhouettes
    const boardsMarkup = boards.map(b=>K.at(b.x,b.y,K.board('',b.w,b.h))).join('');

        const edgeIndices = edges.map((_, i) => i).sort((a, b) => (focusEdges.has(a) ? 1 : 0) - (focusEdges.has(b) ? 1 : 0));
    const edgesMarkup = edgeIndices.map(i => {
      const e = edges[i];
      const d = edgePath(e);
      const isPressed = activeRelation?.index === i && activeRelation?.file === file;
      const isFocus = focusEdges.has(i) || isPressed;
      const isDimmed = hasFocus && !isFocus;
      const classes = [
        'edge-interaction',
        e.isInter ? 'is-inter' : '',
        e.suggestion ? 'is-suggestion' : '',
        isFocus ? 'is-focus' : '',
        isDimmed ? 'is-dimmed' : ''
      ].filter(Boolean).join(' ');

      return `
        <g class="${classes}"
           style="--edge-color:${e.color}"
           tabindex="0" role="button"
           aria-label="查看 ${esc(e.from)} 到 ${esc(e.to)} 的挂载"
           data-edge="${i}"
           aria-pressed="${isPressed}">
          <title>${esc(e.from + ' → ' + e.to + ' · ' + e.label)}</title>
          <path class="wire-casing" d="${d}"/>
          ${e.isBundle ? `<path class="wire-sheath" d="${d}"/>` : ''}
          ${K.wire(d,'',e.color,'wire')}
          <path class="wire-flow" d="${d}"/>
          <path class="edge-hit" d="${d}"/>
          ${e.kind === 'rail' ? `<circle class="rail-port" cx="${e.sx - 4}" cy="${e.sy}" r="3.8"/>` : ''}
          ${e.kind === 'drop' ? `<circle class="tap-dot" cx="${e.sx - 10}" cy="${e.sy}" r="2.2"/>` : ''}
          ${e.isInter ? `<circle class="rail-port" cx="${e.tx}" cy="${e.ty}" r="3.6"/>` : ''}
        </g>`;
    }).join('');

    // 3. Nodes (Bus Pills, IC Chips with MUX pins, Edge Connectors, Mini-Boards)
    const nodesMarkup = nodes.map(n => {
      const isSelected = n.id === selected || (n.alias && n.alias === selected);
      const isDimmed = hasFocus && !focusNodes.has(n.id) && n.kind !== 'board-anchor' && !(n.alias && focusNodes.has(n.alias));
      const classes = ['hw-node', isSelected ? 'selected' : '', isDimmed ? 'is-dimmed' : ''].filter(Boolean).join(' ');

      if (n.kind === 'board-anchor') {
        return `
          <g class="${classes}" tabindex="0" role="button" aria-label="${esc(n.label)}" data-node="Anchor" transform="translate(${n.x},${n.y})">
            <rect class="board-title-pill" width="${n.w}" height="${n.h}" rx="8"/>
            <text class="board-title-text" x="${n.w / 2}" y="17" text-anchor="middle">${esc(n.label)}</text>
          </g>`;
      }

      if (n.kind === 'bus-pill' || n.kind === 'bus-bundle') {
        const isWholeRail = Boolean(n.alias);
        const railLine = isWholeRail ? K.at(-n.x,-n.y,
          K.wire(`M${n.portX} ${n.y+12}H${n.railEndX}`,'',n.color,'rail-stroke')+
          `<circle cx="${n.portX}" cy="${n.y+12}" r="3.6" fill="#eef0f6" stroke="${n.color}" stroke-width="1.6"/>`+
          K.at(n.railEndX-5,n.y+12,`<g transform="scale(.68)">${K.port(null,false)}</g>`)+
          nodes.filter(c=>c.kind==='chip' && c.y===n.y+32).map(c=>K.wire(`M${c.x+17} ${n.y+12}q8 0 8 8v13`,'',n.color,'rail-stroke')).join('')):'';
        const scale=n.h/41;
        return `<g class="${classes}" style="--bus-color:${n.color}" tabindex="0" role="button" aria-label="${esc(n.label)}" data-node="${esc(n.alias||n.id)}" transform="translate(${n.x},${n.y})">
            ${railLine}
            <g transform="translate(0 ${n.h/2}) scale(${scale})">${K.bus(n.label,0,n.color,n.w/scale)}</g>
            ${n.bundle ? `
              <g role="button" tabindex="0" aria-label="展开 ${esc(n.label)}" data-toggle-bundle="${esc(n.bundle)}" transform="translate(${n.w - 22},${(n.h - 18) / 2})">
                <circle class="bundle-expand-circle" cx="9" cy="9" r="9"/>
                <path class="bundle-plus" d="M5.5 9h7M9 5.5v7"/>
              </g>` : ''}
            ${isSelected ? selectionBoxMarkup(-4, -4, n.w + 8, n.h + 8) : ''}
          </g>`;
      }

      if (n.kind === 'chip') {
        const scale = mode==='whole'?.52:.7;
        const centerX=n.w/2,centerY=n.h/2;
        return `<g class="${classes}" tabindex="0" role="button" aria-label="${esc(n.label)}" data-node="${esc(n.id)}" transform="translate(${n.x},${n.y})">
          <title>${esc(n.label)}</title>
          ${isSelected?K.at(centerX,centerY,`<g transform="scale(${scale*.9})">${K.selection()}</g>`):''}
          ${packageAt(n.code,centerX,centerY,scale,!/^hisport/i.test(parents(n.id)[0]))}
          ${n.sub?`<text class="chip-sub" x="${centerX}" y="${n.h+31}" text-anchor="middle">${esc(n.sub)}</text>`:''}
          </g>`;
      }

      if (n.kind === 'edge-connector') {
        return `
          <g class="${classes}" tabindex="0" role="button" aria-label="${esc(n.label)}" data-node="${esc(n.id)}" transform="translate(${n.x},${n.y})">
            <g transform="translate(0 9) scale(.76)">${K.port(n.sub.replace('Slot ',''),n.hasCand)}</g>
            ${isSelected ? selectionBoxMarkup(-5, -5, n.w + 10, n.h + 10) : ''}
          </g>`;
      }

      if (n.kind === 'mini-board') {
        const child=n.previewFile?copies[n.previewFile]:null;
        const childMt=child?.ManagementTopology||{};
        const buses=(childMt.Anchor?.Buses||[]).slice(0,3);
        const mini=buses.map((bus,bi)=>{
          const y=55+bi*65,c=busColor(bus);
          const chips=(childMt[bus]?.Chips||[]).slice(0,3);
          return K.at(0,y,`<g transform="scale(.5)">${K.wire('M0 0H456','',c)}${K.at(16,0,K.bus(bus,0,c,Math.max(115,50+bus.length*12)))}</g>`)+
            chips.map((id,ci)=>{
              const x=73+ci*65;
              return K.wire(`M${x-7} ${y}q7 0 7 7v18`,'',c,'rail-stroke')+packageAt(chipShortCode(id),x,y+31,.43,false);
            }).join('');
        }).join('');
        return `<g class="${classes}" tabindex="0" role="button" aria-label="${esc(n.label+' · '+n.sub)}" data-node="${esc(n.id)}" transform="translate(${n.x},${n.y})">
          <rect class="board-title-pill" x="0" y="-34" width="${Math.min(240,Math.max(130,n.label.length*7))}" height="26" rx="6"/><text class="board-title-text" x="10" y="-16">${esc(n.label)}</text>
          ${K.board('',n.w,n.h)}
          ${mini||`<text class="chip-sub" x="125" y="118" text-anchor="middle">${n.hasCand?'选择硬件版本后展开':'板卡文件待补充'}</text>`}
          <text class="chip-sub" x="125" y="242" text-anchor="middle">${esc(n.sub)}</text>
          ${isSelected?selectionBoxMarkup(-5,-5,260,270):''}
        </g>`;
      }

      return '';
    }).join('');

    $('#graph').innerHTML = defs + boardsMarkup + edgesMarkup + nodesMarkup;

    // Update HUD indicators
    $('#scope').textContent = `${board().Unit?.Name || '板卡'} · ${file} · ${mode === 'whole' ? '全量板间拓扑' : '板内原理拓扑'} · R${revision}`;
    $('#breadcrumbs').innerHTML = `<button data-back="-1">全量拓扑</button>${trail.map((t, i) => `<span>/</span><button data-back="${i}">${esc(t.connector)}</button>`).join('')}<span>/ ${esc(board().Unit?.Name || file)}</span>`;

    $('#whole').classList.toggle('active', mode === 'whole');
    $('#inside').classList.toggle('active', mode === 'inside');

    const total = groups.size;
    const collapsed = [...groups.values()].filter(g => !expandedGroups.has(groupKey(g))).length;
    $('#bundle-summary').textContent = mode === 'inside'
      ? `${total} 组可汇聚 · ${collapsed} 组已收起 · ${nodes.length} 个对象`
      : '点击连接器查看下游板卡候选';
    $('#collapse-buses').disabled = $('#expand-buses').disabled = mode !== 'inside' || total === 0;

    inspect();
    $('.inspector-column').hidden=selected==='Anchor' && !activeRelation;

    renderRelation();
    renderPrediction();
    $('.kit-dock').dataset.mode=mode;
  }

  function renderRelation() {
    const panel = $('#edge-inspector');
    const g = groups.get(selected);
    const edge = activeRelation?.file === file ? edges[activeRelation.index] : null;
    if (!g && !edge) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;
    const refs = g
      ? g.members.map(m => ({ from: g.parent, to: m.id, key: 'Buses', index: m.index, path: m.path }))
      : edge.refs;
    const aggregate = refs.length > 1;
    const title = aggregate ? '总线汇聚 · ' + refs.length + ' 条' : '连线详情';
    const from = g ? g.parent : edge.from;
    const to = g ? g.type + ' 总线分组' : edge.to;

    panel.innerHTML = `
      <div class="edge-detail-head">
        <h3>${esc(title)}</h3>
        <button id="close-relation" aria-label="关闭连线详情">×</button>
      </div>
      <div class="edge-endpoints">
        <small>起点</small>
        <strong>${esc(from)}</strong>
        <small>${aggregate ? '分组（显示层）' : '终点'}</small>
        <strong>${esc(to)}</strong>
      </div>
      <p class="muted">${aggregate
        ? '以下每一条均来自原始 Buses 数组，汇聚不修改 CSR。'
        : edge.summary
          ? '此线汇总展示 Anchor 经总线到 Connector 的路径；原始挂载见下方。'
          : '原始拓扑挂载关系。'}</p>
      <p class="edge-file">${esc(file)} · R${revision}</p>
      ${aggregate ? `<button class="bundle-detail-toggle" data-toggle-bundle="${esc(g?.id || edge.group)}">${expandedGroups.has(groupKey(g || groups.get(edge.group))) ? '收起此组' : '展开独立总线'} · ${refs.length} 条</button>` : ''}
      <div class="bus-members">
        ${refs.map(r => `
          <article class="bus-member">
            <div>
              <strong>${esc(r.to)}</strong>
              <span class="tag">${esc(bundleApi.family(r.key === 'Buses' ? r.to : r.from))}</span>
            </div>
            <small>${esc(r.from)} → ${esc(r.to)}</small>
            <code>${esc(r.path)}</code>
            <button data-locate-bus="${esc(r.to)}">定位对象 →</button>
          </article>`).join('')}
      </div>
      <details class="source-evidence" open>
        <summary>原始字段依据</summary>
        <pre>${esc(refs.map(r => r.path + ' = ' + JSON.stringify(board().ManagementTopology[r.from]?.[r.key]?.[r.index])).join('\n'))}</pre>
      </details>`;
  }

  const inletId = 'Lm75_InletTemp';
  function renderPrediction() {
    const step = assistantStep;
    if (inspectingChip || !step || file !== db.root || mode !== 'inside' || selected !== inletId || activeRelation) return;
    const chip = nodes.find(n => n.id === inletId);
    if (!chip) return;
    const {phase,activeTask,values,proposal:change,requested,report} = step;
    const action = phase === 'running' ? activeTask : phase;
    const titles = {
      read:'读取当前配置', locate:'定位采集芯片', refs:'追踪关联告警', rule:'检查门限顺序',
      decision:'门限冲突 · 待确认', preview:phase==='running'?'生成变更预览':'待应用',
      apply:'正在应用', validate:'正在核对引用', review:'已应用 · 局部核对完成',
      retained:'保留原值', rolledback:'已撤销', paused:'已暂停', validation_setup:'待验证',
      simulation_review:'离线演示完成', delivery_review:'待审阅', completed:'评审包已生成'
    };
    const conflict = action==='decision';
    const candidate = conflict || action==='rule' ? {...values,minor:requested}
      : change && !change.applied && ['preview','apply','paused'].includes(action) ? change.after : null;
    const format = key => values[key] + (candidate && values[key]!==candidate[key] ? ' → '+candidate[key] : '')+'°C';
    const detail = action==='refs' ? '一般、严重告警各引用一项门限'
      : action==='locate' ? 'I2c_8 → '+inletId
      : conflict ? '一般门限需低于严重门限，当前值未变'
      : report && !candidate ? '引用核对 '+report.references+' / '+report.total
      : candidate ? '当前值 → 候选值' : '工作副本 · R'+step.revision;
    const tone = conflict ? '#b95a0a' : report && !candidate ? '#08775b' : '#335bd8';
    $('#graph').insertAdjacentHTML('beforeend',`
      <g class="prediction" transform="translate(${chip.x+chip.w/2},${chip.y+chip.h+44})" role="status">
        <path d="M0 -6V0" stroke="${tone}"/>
        <rect x="-141" width="282" height="84" rx="13" fill="white" stroke="${tone}" stroke-opacity=".38" filter="url(#board-shadow)"/>
        <text x="-126" y="21" font-weight="600">进风温度</text>
        <text x="126" y="21" text-anchor="end" fill="${tone}">${esc(titles[action]||'配置进度')}</text>
        <text x="-126" y="46">一般 ${esc(format('minor'))}</text>
        <text x="8" y="46">严重 ${esc(format('major'))}</text>
        <text x="-126" y="69" fill="#63718a" font-size="11">${esc(detail)}</text>
      </g>`);
    $('.inspector-column').hidden=true;
  }

  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== parent || event.data?.type !== 'csr-prediction') return;
    inspectingChip=false;
    assistantStep=event.data.step;
    if (!assistantStep) { draw(); return; }
    if (file !== db.root) rootOverview();
    locateBus(inletId);
  });

  function locateBus(id) {
    if (mode === 'whole') mode = 'inside';
    const seen = new Set();
    function reveal(target) {
      if (seen.has(target)) return;
      seen.add(target);
      for (const r of bundleApi.references(board().ManagementTopology, target)) {
        for (const g of bundleApi.groups(board().ManagementTopology, r.from)) {
          if (g.members.some(m => m.id === target) && g.count > 1) expandedGroups.add(groupKey(g));
        }
        reveal(r.from);
      }
    }
    reveal(id);
    selected = id;
    activeRelation = null;
    proposal = null;
    build();

    const n = nodes.find(node => node.id === id);
    if (n) {
      const rect = $('#viewport').getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const predict = assistantStep && id === inletId;
      view.w = predict ? Math.max(380,rect.width / Math.max(.5,Math.min(1.12,(rect.height-138)/240))) : Math.min(view.w, 1050);
      view.h = (view.w * rect.height) / Math.max(1, rect.width);
      view.x = n.x + (n.w || 64) / 2 - view.w / 2;
      view.y = n.y + (n.h || 42) / 2 - view.h / 2;
      if (predict) {
        view.x = Math.max(32,n.x+32-view.w*.6);
        view.y = n.y + 98 - view.h / 2;
      }
      applyView();
      $('#hint').textContent = '已定位 ' + id + ' · ' + file;
    }
  }

  function inspect() {
    const inspector=$('.inspector-column');
    const chip=!activeRelation && nodes.some(n=>n.kind==='chip'&&n.id===selected);
    inspector.classList.toggle('kit-chip',chip);
    inspector.classList.remove('kit-source');
    inspector.querySelector('.card-header strong').textContent=chip?'器件配置':'拓扑详情';
    const address=board().Objects?.[selected]?.Address;
    const links=board().ManagementTopology[selected]||{};
    const attached=['Buses','Chips','Connectors'].flatMap(key=>links[key]||[]);
    const context=selected.startsWith('@')?null:{
      id:selected==='Anchor'?board().Unit?.Name||file:selected, file,
      source:{Unit:board().Unit,ManagementTopology:{[selected]:board().ManagementTopology[selected]},Objects:{[selected]:board().Objects?.[selected]}},
      parent:parents(selected).join(' / '),address,attached
    };
    parent.postMessage({type:'kit-selection',context},location.origin);
    if (groups.has(selected)) {
      const g = groups.get(selected);
      $('#selection').innerHTML = `<h3>${esc(g.type)} 总线分组</h3><p class="muted">${g.count} 条 · 挂载于 ${esc(g.parent)}</p>`;
      $('#properties').innerHTML = '<h3>源字段</h3><p class="muted">展开此分组或点击上方成员可查看原始总线定义。</p>';
      $('#candidates').hidden = true;
      renderProposal();
      return;
    }
    const obj = board().Objects?.[selected] || {};
    const ps = parents(selected);
    $('#selection').innerHTML = `<h3>${esc(selected)}</h3><small>${esc(kind(selected))} · ${esc(file)}</small><p class="muted">挂载：${esc(ps.join(' / ') || '本板根节点')}</p>`;
    $('#properties').innerHTML = `<h3>源字段</h3><code>${esc(board().ManagementTopology[selected] ? 'ManagementTopology.' + selected : 'Objects.' + selected)}</code><pre>${esc(JSON.stringify(selected === 'Anchor' ? board().ManagementTopology.Anchor : board().ManagementTopology[selected] ? { ManagementTopology: board().ManagementTopology[selected], Objects: obj } : obj, null, 2))}</pre>${typeof obj.Address === 'number' ? '<label>电路地址（十进制）<input id="address" type="number" min="0" step="1" value="' + obj.Address + '"></label><button id="preview">预览差异</button>' : ''}`;

    if(chip){
      $('#selection').innerHTML=K.panel(selected,{file,parent:context.parent||'Anchor'});
      const tabs=$('#selection').querySelectorAll('button');
      tabs.forEach((tab,i)=>tab.onclick=()=>{
        tabs.forEach(t=>t.setAttribute('aria-pressed',String(t===tab)));
        inspector.classList.toggle('kit-source',i===1);
      });
      if(address===undefined)$('#properties').insertAdjacentHTML('beforeend','<small>此器件未定义独立电路地址</small>');
    }
    const c = $('#candidates');
    c.hidden = !selected.startsWith('Connector_');
    if (!c.hidden) {
      const expected = [obj.Bom, obj.Id, obj.AuxId].filter(Boolean).join('_') + '.sr';
      const candidates = Object.keys(db.boards).filter(f => f !== file && obj.Bom && f.startsWith(String(obj.Bom) + '_'));
      c.innerHTML = `<h3>展开下游板卡</h3><div class="notice">IdentifyMode ${esc(obj.IdentifyMode ?? '未指定')} · ${obj.IdentifyMode === 2 ? '按标识匹配文件' : '需要手动选择板卡文件'}<br>预期文件：${esc(expected)}</div>${candidates.length ? '<p class="muted">以下仅按 BOM 筛选候选，请核对板卡版本：</p>' + candidates.map(f => `<button class="candidate" data-file="${esc(f)}"><strong>${esc(db.boards[f].Unit?.Name || db.boards[f].Unit?.Type || '板卡')}</strong><br><small>${esc(f)}</small></button>`).join('') : '<p class="muted">仓库快照无对应硬件候选，连接保持未解析。</p>'}`;
    }
    $('#hint').textContent = mode === 'whole'
      ? '点击总线或连接器高亮完整链路 · 滚轮缩放 · 拖拽平移'
      : '点击总线药丸、IC 器件或边缘连接器查看挂载关系 · 点击 ＋ 展开总线';
    renderProposal();
  }

  function renderProposal() {
    const p = $('#proposal');
    p.hidden = !proposal;
    if (proposal) {
      p.innerHTML = `<h3>地址修改 · 候选差异</h3><p>${esc(proposal.id)}</p><p class="diff">Address ${proposal.before} → ${proposal.after}</p><small>仅修改本地工作副本；尚未执行地址冲突与设备验证。</small><div class="actions"><button class="primary" id="apply">确认应用</button><button id="cancel">放弃</button></div>`;
    }
  }

  function open(f) {
    trail.push({ file, connector: selected, mode, view: { ...view } });
    file = f;
    mode = 'inside';
    for(const g of bundleApi.groups(board().ManagementTopology,'Anchor')) expandedGroups.add(groupKey(g));
    selected = 'Anchor';
    proposal = null;
    activeRelation = null;
    build();
    readableView();
    $('#messages').innerHTML = '<p class="muted">上下文已切换至 ' + esc(file) + '。所选文件由用户明确选择。</p>';
  }

  function toggleBundle(id) {
    const g = groups.get(id);
    if (!g) return;
    const key = groupKey(g);
    if (expandedGroups.has(key)) {
      expandedGroups.delete(key);
      selected = g.id;
    } else {
      expandedGroups.add(key);
      selected = g.parent;
    }
    activeRelation = null;
    build();
    fit();
  }

  /* Interactions */
  $('#graph').addEventListener('click', e => {
    const toggle = e.target.closest('[data-toggle-bundle]');
    if (toggle) {
      toggleBundle(toggle.dataset.toggleBundle);
      return;
    }
    const edge = e.target.closest('[data-edge]');
    if (edge) {
      const index = Number(edge.dataset.edge);
      const relation = edges[index];
      selected = relation.to;
      proposal = null;
      activeRelation = { index, file };
      draw();
      return;
    }
    const g = e.target.closest('[data-node]');
    if (!g) return;
    selected = g.dataset.node;
    inspectingChip = selected === inletId;
    const added=draftBoards.find(d=>d.id===selected);
    if(added){open(added.file);return;}
    if(mode==='whole' && selected.startsWith('Connector_')) {
      const obj=board().Objects?.[selected]||{};
      const choices=assignedBoards.has(selected)?[assignedBoards.get(selected)]:Object.keys(db.boards).filter(f=>f!==file&&obj.Bom&&f.startsWith(String(obj.Bom)+'_'));
      if(choices.length===1){open(choices[0]);return;}
    }
    proposal = null;
    activeRelation = null;
    draw();
  });

  $('#graph').addEventListener('keydown', e => {
    if (['Enter', ' '].includes(e.key) && e.target.closest('[data-toggle-bundle],[data-node],[data-edge]')) {
      e.preventDefault();
      e.target.closest('[data-toggle-bundle],[data-node],[data-edge]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
  });

  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.file) open(b.dataset.file);
    if (b.dataset.toggleBundle) {
      toggleBundle(b.dataset.toggleBundle);
      return;
    }
    if (b.dataset.locateBus) {
      locateBus(b.dataset.locateBus);
      return;
    }
    if (b.id === 'close-relation') {
      activeRelation = null;
      if (groups.has(selected)) selected = groups.get(selected).parent;
      draw();
      return;
    }
    if (b.dataset.back !== undefined) {
      const i = Number(b.dataset.back);
      if (i === -1) {
        file = db.root;
        trail = [];
        mode = 'whole';
        selected = 'Anchor';
        activeRelation = null;
        build();
        readableView();
      } else {
        const t = trail[i];
        if (t) {
          file = t.file;
          activeRelation = null;
          selected = t.connector;
          mode = t.mode;
          trail = trail.slice(0, i);
          build();
          view = t.view;
          applyView();
        }
      }
      proposal = null;
      renderProposal();
    }
    if (b.id === 'preview') {
      const value = Number($('#address').value);
      if (!Number.isSafeInteger(value) || value < 0 || $('#address').value === '') {
        alert('请输入非负整数地址');
        return;
      }
      const old = board().Objects[selected].Address;
      if (value === old) return;
      proposal = { file, id: selected, before: old, after: value };
      renderProposal();
      $('#hint').textContent = `候选：${selected} Address ${old} → ${value}，尚未应用`;
    }
    if (b.id === 'apply' && proposal) {
      redo.length=0;
      undo.push({ ...proposal });
      copies[proposal.file].Objects[proposal.id].Address = proposal.after;
      proposal = null;
      revision++;
      $('#version').innerHTML = `工作副本 R${revision} <button id="undo">撤销</button>`;
      build();
    }
    if (b.id === 'cancel') {
      proposal = null;
      draw();
    }
    if (b.id === 'undo' && undo.length) {
      const p = undo.pop();
      redo.push(p);
      copies[p.file].Objects[p.id].Address = p.before;
      revision++;
      proposal = null;
      $('#version').innerHTML = `工作副本 R${revision}${undo.length ? ' <button id="undo">撤销</button>' : ''}`;
      build();
    }
  });

  $('#whole').onclick = () => { file=db.root; trail=[]; mode = 'whole'; selected = 'Anchor'; activeRelation = null; build(); readableView(); };
  $('#inside').onclick = () => { mode = 'inside'; selected = 'Anchor'; activeRelation = null; build(); readableView(); };
  $('#collapse-buses').onclick = () => {
    for (const key of [...expandedGroups]) if (key.startsWith(file + '|')) expandedGroups.delete(key);
    selected = 'Anchor'; activeRelation = null; build(); fit();
  };
  $('#expand-buses').onclick = () => {
    for (const parent of Object.keys(board().ManagementTopology)) {
      for (const g of bundleApi.groups(board().ManagementTopology, parent)) {
        if (g.count > 1) expandedGroups.add(groupKey(g));
      }
    }
    selected = 'Anchor'; activeRelation = null; build(); fit();
  };
  $('#fit').onclick = fit;
  $('#routing').onchange = e => { route = e.target.value; draw(); };

  // Light / Dark Studio Theme Toggle (Images 1-3 vs Image 4)
  $('#theme-toggle').onclick = () => {
    const root = document.documentElement;
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    $('#theme-toggle').textContent = next === 'dark' ? '浅色' : '深色';
  };

  for (const [id, s] of [['zoomin', 0.82], ['zoomout', 1.22]]) {
    $('#' + id).onclick = () => {
      const cx = view.x + view.w / 2;
      const cy = view.y + view.h / 2;
      view.w *= s;
      view.h *= s;
      view.x = cx - view.w / 2;
      view.y = cy - view.h / 2;
      applyView();
    };
  }

  $('#graph').addEventListener('wheel', e => {
    e.preventDefault();
    const rect = $('#graph').getBoundingClientRect();
    const rx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ry = (e.clientY - rect.top) / Math.max(1, rect.height);
    const scale = e.deltaY > 0 ? 1.1 : 0.91;
    const nw = Math.max(320, Math.min(6000, view.w * scale));
    const nh = (nw / view.w) * view.h;
    view.x += (view.w - nw) * rx;
    view.y += (view.h - nh) * ry;
    view.w = nw;
    view.h = nh;
    applyView();
  }, { passive: false });

  $('#ask').onsubmit = e => {
    e.preventDefault();
    const q = $('#question').value.trim();
    if (!q) return;
    const ps = parents(selected);
    const obj = board().Objects?.[selected] || {};
    $('#messages').innerHTML = `<p><strong>你 · ${esc(selected)}</strong><br>${esc(q)}</p><p class="notice">CSR 字段解释<br>${esc(selected)} ${ps.length ? '挂载于 ' + esc(ps.join(' / ')) : '是当前板卡根节点'}。${obj.Address !== undefined ? 'Address 原值为 ' + esc(obj.Address) + '。' : ''}${selected.startsWith('Connector_') ? '展开下游需要核对 IdentifyMode 和板卡文件。' : '详细属性见上方源字段。'}<br><small>依据：${esc(file)} / ManagementTopology${ps.length ? '.' + ps[0] : '.Anchor'} · R${revision}</small></p>`;
    $('#question').value = '';
  };

  let drag = null;
  $('#graph').addEventListener('pointerdown', e => {
    if (e.target.closest('[data-node],[data-edge],[data-toggle-bundle]')) return;
    drag = { x: e.clientX, y: e.clientY, v: { ...view } };
    e.currentTarget.setPointerCapture(e.pointerId);
  });
  $('#graph').addEventListener('pointermove', e => {
    if (!drag) return;
    const r = e.currentTarget.getBoundingClientRect();
    const scale = Math.max(view.w / r.width, view.h / r.height);
    view.x = drag.v.x - (e.clientX - drag.x) * scale;
    view.y = drag.v.y - (e.clientY - drag.y) * scale;
    applyView();
  });
  $('#graph').addEventListener('pointerup', () => (drag = null));
  $('#graph').addEventListener('pointercancel', () => (drag = null));

  const panel=$('#board-panel');
  const content=$('#board-list');
  const rootOverview=()=>{file=db.root;trail=[];mode='whole';selected='Anchor';activeRelation=null;build();readableView();};
  {
    content.innerHTML=Object.entries(copies).filter(([f,b])=>f!==db.root&&b.Unit?.Name).map(([f,b])=>`<button class="board-choice" data-add-file="${esc(f)}"><strong>${esc(b.Unit.Name)}</strong><small>${esc(f)}</small><span>${(b.ManagementTopology?.Anchor?.Buses||[]).length} 条板内总线　＋ 添加</span></button>`).join('');
  }
  panel.addEventListener('click',e=>{
    const add=e.target.closest('[data-add-file]');
    if(add){draftBoards.push({id:'@added-'+Date.now(),file:add.dataset.addFile,connected:false});panel.hidePopover();rootOverview();readableView(draftBoards[draftBoards.length-1].id);$('#draft-note').textContent='板卡已添加，点击“建议连线”继续';return;}
  });
  function focusConnection(id){
    const n=nodes.find(n=>n.id===id),e=edges.find(e=>e.to===id&&e.isInter);
    if(!n||!e){readableView(id);return;}
    const r=$('#viewport').getBoundingClientRect();
    const x=Math.min(e.sx,n.x)-50,y=Math.min(e.sy,n.y)-95;
    let w=Math.max(e.sx,n.x+n.w)+50-x,h=Math.max(e.sy,n.y+n.h)+65-y;
    if(w/h<r.width/r.height)w=h*r.width/r.height;else h=w*r.height/r.width;
    view={x,y,w,h};applyView();
  }
  const undoLink=document.createElement('button');undoLink.id='undo-suggest-link';undoLink.textContent='撤销建议连接';undoLink.hidden=true;$('.draft-actions').append(undoLink);
  $('#suggest-link').onclick=()=>{
    const d=[...draftBoards].reverse().find(d=>!d.connected);
    if(!d){$('#draft-note').textContent='先添加一块待连接板卡';return;}
    const match=Object.entries(copies[db.root].Objects||{}).find(([id,obj])=>id.startsWith('Connector_')&&!assignedBoards.has(id)&&obj.Bom&&d.file.startsWith(String(obj.Bom)+'_'));
    if(!match){$('#draft-note').textContent='未找到匹配端口，请核对板卡版本';return;}
    const [connector]=match;
    assignedBoards.set(connector,d.file);d.connected=true;suggestedLinks.push({connector,board:d.id});revision++;
    rootOverview();focusConnection(connector);undoLink.hidden=false;
    $('#draft-note').textContent='已建议连接 · 蓝紫虚线 · 可撤销';
  };
  undoLink.onclick=()=>{
    const link=suggestedLinks.pop();if(!link)return;
    assignedBoards.delete(link.connector);const d=draftBoards.find(d=>d.id===link.board);if(d)d.connected=false;
    revision++;rootOverview();if(d)readableView(d.id);undoLink.hidden=!suggestedLinks.length;
    $('#draft-note').textContent='已撤销，板卡恢复待连接';
  };
  const menu=$('#kit-menu');
  function choices(title,items) {
    menu.innerHTML='<strong>'+esc(title)+'</strong>';
    for(const [label,run] of items){
      const button=document.createElement('button');
      button.textContent=label;
      button.onclick=()=>{menu.hidePopover();run();};
      menu.append(button);
    }
    menu.showPopover();
  }
  function hardwareCommand(cmd){
    if(['csr','check','split'].includes(cmd)){
      parent.postMessage({type:'kit-command',cmd},location.origin);
      return;
    }
    const button={board:'add-board',out:'zoomout',in:'zoomin',fit:'fit'}[cmd];
    if(button){$('#'+button).click();return;}
    if(cmd==='folder')return choices('板卡文件',Object.keys(copies).map(f=>[f,()=>f===db.root?rootOverview():open(f)]));
    if(cmd==='tree'||cmd==='layers')return choices('拓扑与图层',[
      ['全量拓扑',()=>$('#whole').click()],['板内拓扑',()=>$('#inside').click()],
      ...['collapse-buses','expand-buses'].map(id=>[$('#'+id).textContent,()=>{mode='inside';$('#inside').click();$('#'+id).click();}]),
      ['适应画布',fit],['显示 / 隐藏地址',()=>hardwareCommand('tag')]
    ]);
    if(cmd==='move')$('#graph').classList.toggle('pan');
    if(cmd==='tag')$('#graph').classList.toggle('hide-labels');
    if(cmd==='keys')choices('快捷操作 · 滚轮缩放，拖动平移',[
      ['0　适应画布',fit],['+　放大',()=>hardwareCommand('in')],['−　缩小',()=>hardwareCommand('out')],['Esc　关闭详情',()=>$('#close-details').click()]
    ]);
    if(cmd==='chip'||cmd==='connector'){
      const key=cmd==='chip'?'Chips':'Connectors';
      const ids=[...new Set(Object.values(board().ManagementTopology).flatMap(t=>t[key]||[]))];
      choices(key==='Chips'?'定位板内芯片':'定位连接器',ids.map(id=>[id,()=>{inspectingChip=true;locateBus(id);}]));
    }
    if(cmd==='undo'){
      if(undo.length)$('#undo').click();
      else if(suggestedLinks.length)undoLink.click();
      else choices('暂无可撤销的修改',[]);
    }
    if(cmd==='redo'){
      if(!redo.length)return choices('暂无可重做的地址修改',[]);
      const p=redo.pop();undo.push(p);copies[p.file].Objects[p.id].Address=p.after;
      revision++;proposal=null;
      $('#version').innerHTML='工作副本 R'+revision+' <button id="undo">撤销</button>';
      build();
    }
  }
  $('#close-details').onclick=()=>{
    $('.inspector-column').hidden=true;
    if(inspectingChip && selected===inletId){inspectingChip=false;renderPrediction();}
  };
  document.addEventListener('click',e=>{
    const g=e.target.closest('[data-command]');
    if(g)hardwareCommand(g.dataset.command);
  });
  document.addEventListener('keydown',e=>{
    if(e.target.closest('input,select,textarea')||e.metaKey||e.ctrlKey)return;
    const g=e.target.closest('[data-command]');
    if(g&&['Enter',' '].includes(e.key)){e.preventDefault();hardwareCommand(g.dataset.command);return;}
    const cmd={'0':'fit','+':'in','=':'in','-':'out'}[e.key];
    if(cmd)hardwareCommand(cmd);
    if(e.key==='Escape')$('#close-details').click();
  });
  for (const g of bundleApi.groups(board().ManagementTopology,'Anchor')) expandedGroups.add(groupKey(g));
  build();
  readableView();
  let measured=false;
  new ResizeObserver(entries=>{
    const r=entries[0].contentRect;
    if(r.width>0 && r.height>0){if(assistantStep && !inspectingChip && selected===inletId && file===db.root && !activeRelation && !proposal) locateBus(inletId);
      else if(!measured) readableView();
      else applyView();
      measured=true;}
  }).observe($('#viewport'));
})();
