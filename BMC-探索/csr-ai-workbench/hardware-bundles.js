/* Display-only grouping of real ManagementTopology arrays. No CSR mutation. */
((root)=>{
  const pointer=(...parts)=>'/'+parts.map(x=>String(x).replace(/~/g,'~0').replace(/\//g,'~1')).join('/');
  const family=id=>/^I2cMux/i.test(id)?'I²C MUX':/^I2c(?:_|$)/i.test(id)?'I²C':/^Hisport/i.test(id)?'HiSport':/^Jtag/i.test(id)?'JTAG':/^SMBus/i.test(id)?'SMBus':'其他总线';
  function groups(topology,parent){
    const buckets=new Map();
    (topology[parent]?.Buses||[]).forEach((id,index)=>{
      const type=family(id);if(!buckets.has(type))buckets.set(type,[]);
      buckets.get(type).push({id,index,path:pointer('ManagementTopology',parent,'Buses',index)});
    });
    return [...buckets].map(([type,members])=>({id:'@bundle:'+parent+':'+type,parent,type,members,count:members.length,path:pointer('ManagementTopology',parent,'Buses')}));
  }
  function references(topology,target){
    const refs=[];for(const [parent,record]of Object.entries(topology))for(const key of ['Buses','Chips','Connectors'])
      (record?.[key]||[]).forEach((id,index)=>{if(id===target)refs.push({from:parent,to:id,key,index,path:pointer('ManagementTopology',parent,key,index)})});
    return refs;
  }
  root.CsrBundles={groups,references,pointer,family};
})(typeof window!=='undefined'?window:globalThis);
