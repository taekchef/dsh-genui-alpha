// A receipt needs three independent pieces of evidence: a native final edit,
// the matching VM result and a visible, enabled control in the painted frame.
// Explicit confirmation in the parent is the only way to enqueue this data.
export function receipts(notify, revoke) {
  const initial = new Map(), edits = new Map()
  let blocked = false, offered, confirmed
  function update() {
    const entries = [...edits.values()].filter(e=>e.done && e.painted)
    const next = entries.length ? JSON.stringify(Object.fromEntries(entries.map(e=>[e.field,e.value]))) : ''
    if (offered === next) return
    offered = next
    if (confirmed) {
      confirmed = ''
      revoke()
    }
    notify(entries.map(e=>e.field+' '+e.value).join('，'))
  }
  return {
    reset() {
      edits.clear()
      update()
    },
    input(node,event) {
      if (blocked || event.kind !== 'onChange' || !node.p.share) return
      edits.delete(node.id)
      if (initial.has(node.id) && initial.get(node.id)!==event.value) {
        edits.set(node.id,{field:node.p.share,value:event.value,seq:event.seq})
      }
      update()
    },
    commit({target,seq,value}) {
      const e = edits.get(target)
      if (e && seq>=e.seq && e.value===value) e.done = true
      update()
    },
    painted(frame,nodes,eligible) {
      if (frame.hasField || [...nodes.values()].some(n=>n.tag==='Field')) blocked=true
      if (blocked) return this.reset()
      for (const id of initial.keys()) if (!nodes.has(id)) initial.delete(id)
      for (const n of nodes.values()) if (n.p.share && !initial.has(n.id)) initial.set(n.id,n.p.value)
      for (const [id,e] of edits) {
        const node = nodes.get(id)
        if (frame.throughSeq < e.seq) continue
        if (frame.invalidated.includes(id) || !eligible.includes(id) || !node?.events.includes('onChange') ||
            node.p.share!==e.field || node.p.value!==e.value) edits.delete(id)
        else e.painted = true
      }
      update()
    },
    confirm() {
      if (!offered || blocked) return
      confirmed = offered
      return confirmed
    },
    valid(data,eligible) {
      return !!confirmed && confirmed===JSON.stringify(data) &&
        [...edits].every(([id,e])=>!e.done || !e.painted || eligible.includes(id))
    },
    cleared() {
      if (confirmed) {
        confirmed = ''
        edits.clear()
        update()
      }
    }
  }
}
