// Ephemeral, single-use placement between explicitly paired views in the
// same assistant row. Only eligible renderers see an offer. No guest callback
// runs until the reader activates an eligible destination.
const rows=new WeakMap()
let ticket=0

function source(nodes,id){
  const node=nodes?.get(id),key=node?.transferKey,group=node?.p.dropGroup
  if(typeof key!=='string'||!key.trim()||key!==node.p.drag||node.p.disabled||
    typeof group!=='string'||!/^[\p{L}\p{N}_-]{1,32}$/u.test(group))return
  return {group,key}
}

const accepts=(node,group)=>node?.p.dropGroup===group&&!node.p.disabled&&node.events.includes('onDrop')

function cancel(room,except){
  const old=room?.pending
  if(!old)return
  room.pending=null
  old.cleanup()
  for(const view of [old.from,...old.targets.keys()])if(view!==except)view.offer(null)
}

export function placements(row,current,offer){
  let room
  function nodes(){
    if(!room||row?.()!==room.row)return
    const view=current()
    if(view?.frame.hasField===false)return view.nodes
  }
  const self={nodes,offer}
  function clear(){
    if(!room)return
    const p=room.pending
    if(p?.from===self||p?.targets.has(self))cancel(room)
    room.views.delete(self)
    room=null
  }
  function sync(invalidated=[]){
    const owner=row?.()
    if(room&&room.row!==owner)clear()
    if(!owner)return
    if(!room){
      room=rows.get(owner)??{row:owner,views:new Set()}
      room.views.add(self)
      rows.set(owner,room)
    }
    const p=room.pending
    if(!p)return
    if(p.from===self){
      const next=source(nodes(),p.id)
      if(invalidated.includes(p.id)||next?.group!==p.group||next.key!==p.key)cancel(room)
    }else if(p.targets.has(self)){
      const visible=nodes()
      for(const id of p.targets.get(self)){
        if(invalidated.includes(id)||!accepts(visible?.get(id),p.group))return cancel(room)
      }
    }
  }
  function pick(id){
    if(id==null){
      if(room?.pending?.from===self||room?.pending?.targets.has(self))cancel(room,self)
      return
    }
    sync()
    const item=source(nodes(),id)
    if(!item)return
    cancel(room,self)
    const targets=new Map()
    for(const view of room.views){
      if(view===self)continue
      const ids=new Set()
      for(const n of view.nodes()?.values()??[])if(accepts(n,item.group))ids.add(n.id)
      if(ids.size)targets.set(view,ids)
    }
    if(!targets.size)return
    const doc=room.row.ownerDocument
    const outside=e=>{if(e.type==='pointerdown'||e.key==='Escape')cancel(room)}
    doc?.addEventListener('pointerdown',outside,true)
    doc?.addEventListener('keydown',outside,true)
    room.pending={from:self,id,...item,targets,ticket:++ticket,cleanup(){
      doc?.removeEventListener('pointerdown',outside,true)
      doc?.removeEventListener('keydown',outside,true)
    }}
    for(const view of targets.keys())view.offer({group:item.group,ticket})
  }
  function take(id,token){
    const p=room?.pending
    if(!p||p.ticket!==token||!p.targets.has(self))return null
    const item=source(p.from.nodes(),p.id)
    const valid=item?.group===p.group&&item.key===p.key&&p.targets.get(self).has(id)&&
      accepts(nodes()?.get(id),p.group)
    cancel(room,self)
    return valid?item:null
  }
  return {pick,take,sync,clear}
}
