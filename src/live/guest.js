// This self-contained function is serialized into QuickJS. Do not import or
// close over Worker capabilities here. Nothing in this realm is trusted.
export function guest(blocks, leaves) {
  'use strict'
  const check = (ok, code = 'PROP') => { if (!ok) throw code }
  const isKey = x => Number.isSafeInteger(x) || (typeof x === 'string' && !!x.trim())
  // A JSX key stays in this realm. Tick positions can be fractional, while
  // shared record, control and drag identifiers still obey isKey.
  const isNodeKey = x => isKey(x) || Number.isFinite(x) && !Number.isInteger(x)
  const scalar = x => x === null || typeof x === 'string' || typeof x === 'boolean' || Number.isFinite(x)
  const eachRow = (rows,visit) => {
    check(Array.isArray(rows) && rows.length <= 5000, 'DATA')
    for (const row of rows) {
      check(row && [Object.prototype, null].includes(Object.getPrototypeOf(row)), 'DATA')
      visit(row)
    }
  }
  const records = rows => eachRow(rows,row=>{
    for (const field of Object.keys(row)) {
      const desc = Object.getOwnPropertyDescriptor(row, field)
      check(desc && Object.hasOwn(desc,'value'), 'DATA')
    }
  })
  // A drawing, a table and a plot can use the same model records. Send
  // only the scalar fields each view actually reads, including join keys.
  function project({tag,p,k}) {
    const names=new Set()
    const include=name=>{if(typeof name==='string')names.add(name)}
    include(p.inspect?.key)
    if(tag==='Table') {
      for(const col of p.columns)include(typeof col==='string'?col:col.name)
    } else {
      include(p.x)
      if(Array.isArray(p.y))p.y.forEach(include)
      for(const mark of k) {
        if(mark.tag==='AreaMark')for(const key of ['lower','upper'])include(mark.p[key])
        if(mark.tag==='DotMark')include(mark.p.x)
        if(mark.tag==='IntervalMark')for(const key of ['row','start','end','label'])include(mark.p[key])
      }
    }
    check(names.size<=128,'BUDGET')
    p.data=p.data.map(row=>{
      const out=Object.create(null)
      for(const name of names) {
        const desc=Object.getOwnPropertyDescriptor(row,name)
        if(!desc)continue
        check(scalar(desc.value),'DATA')
        out[name]=desc.value
      }
      return out
    })
  }
  function numbers(values) {
    check(Array.isArray(values), 'DATA')
    for (const n of values) check(n === null || Number.isFinite(n), 'DATA')
    return values.filter(x => x !== null)
  }
  const data = {
    mean(values) {
      const xs = numbers(values)
      if (!xs.length) return null
      const mean = xs.reduce((a,b) => a+b, 0) / xs.length
      check(Number.isFinite(mean), 'DATA')
      return mean
    },
    extent(values) {
      const xs = numbers(values)
      if (!xs.length) return null
      return xs.reduce(([lo, hi], n) => [Math.min(lo,n), Math.max(hi,n)], [xs[0],xs[0]])
    }
  }
  const assets = new WeakMap()
  function resource(value) {
    const ref = Object.freeze({})
    assets.set(ref, value)
    return ref
  }
  const asset = {
    builtin: name => resource({name}),
    inline: (mime, bytes) => resource({src:'data:' + mime + ';base64,' + bytes})
  }
  let root, prior = new Map(), next, owner, serial = 0
  let actions = new Map(), count, timerId = 0, editable = false, failed = false
  const descriptions = new WeakMap(), bindings = new WeakMap(), timers = new Map()
  const missingBinding = Object.freeze({})
  let unbound = false
  const previews = new Set()
  const task = {
    delay(ms) {
      check(editable && Number.isInteger(ms) && ms >= 0 && ms <= 30000, 'EXEC')
      check(timers.size < 8, 'BUDGET')
      return new Promise(resolve => timers.set(++timerId, {ms, resolve}))
    }
  }
  function slot(kind, site, init) {
    check(owner, 'HOOK')
    const index = owner.index++
    if (index === owner.slots.length) {
      // Only an appended document can extend the root's hook list. The
      // staged render owns a copy, so rollback never keeps new slots.
      check((owner.fresh || staged && owner===next.get('root')) && index < 512, 'HOOK')
      owner.slots.push({kind, site, ...init()})
    }
    const current = owner.slots[index]
    check(current?.kind === kind && current.site === site, 'HOOK')
    return current
  }
  // The source pair is matched by identity, never by coincident coordinates.
  // A temporary render borrows its value. No setter or user callback runs.
  let draft, staged, dragInputs=new Map()
  const setters=new WeakMap()
  const getSetter=setters.get.bind(setters), registerSetter=setters.set.bind(setters)
  const {hasOwn,getOwnPropertyDescriptor:descriptor}=Object
  const isArray=Array.isArray, finite=Number.isFinite, apply=Reflect.apply, parse=JSON.parse
  const math=Object.freeze(Object.defineProperties(Object.create(null),Object.getOwnPropertyDescriptors(Math)))
  // Preview and appended source borrow plain state without exposing live
  // arrays/objects to a failed render. Keep cycles and shared references.
  function readDraft(value,pass) {
    if(value===null || typeof value!=='object')return value
    if(value===pass.input)return pass.point
    if(pass.copies.has(value))return pass.copies.get(value)
    if(jsx.has(value) || assets.has(value) || bindings.has(value) || handles.has(value) ||
        descriptions.has(value) || points.has(value) || value===missingBinding)return value
    const proto=Object.getPrototypeOf(value)
    if(!Array.isArray(value) && proto!==Object.prototype && proto!==null)return value
    const copy=Array.isArray(value)?new Array(value.length):Object.create(proto)
    pass.copies.set(value,copy)
    for(const key of Reflect.ownKeys(value)){
      const desc=Object.getOwnPropertyDescriptor(value,key)
      if(Object.hasOwn(desc,'value'))desc.value=readDraft(desc.value,pass)
      Object.defineProperty(copy,key,desc)
    }
    if(!Object.isExtensible(value))Object.preventExtensions(copy)
    return copy
  }
  function useState(value, site) {
    const state = slot('state', site, () => ({value:typeof value === 'function' ? value() : value}))
    if (staged && !owner.fresh && state.value && typeof state.value==='object' && !staged.saved.has(state)) {
      staged.saved.set(state,state.value)
      state.value=readDraft(state.value,staged)
    }
    const set=change => {
      check(editable && !owner, 'HOOK')
      state.value = typeof change === 'function' ? change(state.value) : change
    }
    if(!draft)registerSetter(set,state)
    if(draft?.state===state)return [draft.point,set]
    return [draft?readDraft(state.value,draft):state.value,set]
  }
  // A point reads like any other coordinate pair in formulas. Passing the
  // pair itself to a point-valued prop also links it to the local preview.
  let dragSerial = 0
  const points = new WeakMap(), handles = new WeakMap()
  function useDrag(value, {label, onCommit}, site) {
    const {id}=slot('drag',site,()=>({id:'d'+ ++dragSerial}))
    check(Array.isArray(value) && value.length===2 && value.every(Number.isFinite))
    check(typeof onCommit==='function' && typeof label==='string' && label.trim() && label.length<=160)
    bindDrag(id,value,onCommit)
    const point=draft?.id===id ? draft.point : Object.freeze([value[0],value[1]])
    const binding=Object.freeze({})
    const drag={id,label,onCommit,value:point,input:value}
    points.set(point,drag)
    handles.set(binding,drag)
    return {point,bind:{binding}}
  }
  // Prefer the bound state over object identity. Two independent states
  // may share their initial pair. Nested points can still bind by reference.
  function bindDrag(id,value,commit,site,args) {
    if(draft)return
    const state=getSetter(commit)
    const target=state ? state.value===value && {state} : mapping(site,args,value)
    dragInputs.set(id,target || {input:value})
  }
  function mapping(site,args,value) {
    if(!isArray(args) || !hasOwn(root.maps,site))return
    const {map,point}=root.maps[site]
    const read=i=>{
      const d=descriptor(args,i)
      return d && hasOwn(d,'value') ? d.value : undefined
    }
    const state=getSetter(read(0))
    if(!state || point!==null && point!==isArray(value))return
    // A bound pair follows the pointer directly, even if a wrapper clamps
    // that pair on release.
    if(isArray(value) && state.value===value)return {state}
    // No array iteration, user coercion or accessors in a projection.
    const values={__proto__:null,length:map.length,0:math}
    for(let i=1;i<map.length;i++){
      const v=read(i)
      if(!finite(v))return
      values[i]=v
    }
    return {state,project:apply(map,undefined,values)}
  }
  function handle(node,entry,hidden,site) {
    const {value,label,onChange,origin,__liveArgs,...path}=node.p
    check(typeof onChange==='function')
    const {id}=entry.slots[0]??={id:'d'+ ++dragSerial}
    node.drag={id,label}
    // The artwork may already use this frame's coordinates. Its drawing
    // origin is independent of the track, the input value and grip identity.
    if(origin!==undefined)node.drag.origin=origin
    node.links={at:id}
    node.tag=node.k.length?'Group':'Dot'
    if(!node.k.length)node.drag.marker=true
    node.p=node.k.length?{}:{r:7,fill:'accent',stroke:'surface',strokeWidth:2,vectorEffect:'non-scaling-stroke'}
    if(Array.isArray(value) && !Object.keys(path).length){
      node.p.at=value
    }else{
      check(Number.isFinite(value) || Array.isArray(value))
      // Only trusted Worker code maps a validated scale to SVG coordinates.
      // Without a separate value domain, an arc measures degrees travelled
      // from its start. Supplying either bound keeps the usual mapped scale.
      const sweep=Array.isArray(path.angles) && path.min===undefined && path.max===undefined
        ? Math.abs(path.angles[1]-path.angles[0]) : 100
      node.drag.track=Array.isArray(value)?
        {from:path.min,to:path.max,step:1,...path,value}:
        {min:0,max:sweep,step:sweep<1?sweep/100:1,...path,value}
    }
    bindDrag(id,value,onChange,site,__liveArgs)
    if(!hidden){
      node.events=['onCommit']
      actions.set(node.id,{onCommit:onChange})
    }
  }
  function link(node, callbacks) {
    const {tag,p}=node
    for (const name of ['a','b','at']) {
      const drag=points.get(p[name])
      if (!drag) continue
      node.links ??= {}
      node.links[name]=drag.id
      p[name]=drag.value
    }
    const drag=handles.get(p.binding)
    if (!drag) return
    check((tag==='Circle' || tag==='Ellipse' || tag==='Dot' || tag==='Group') && !callbacks.onCommit)
    // A draggable group is drawn relative to its anchor. Its children can
    // use the full SVG vocabulary without binding each point separately.
    if ((tag==='Group' && !Object.hasOwn(p,'at')) || p.at===drag.input) {
      p.at=drag.value
      node.links={at:drag.id}
    }
    // A binding already supplies the center. Any authored axes must agree.
    // They still pass through normal SVG parsing and Worker bounds checks.
    if (!Object.hasOwn(p,'at')) {
      for(const [i,name] of ['cx','cy'].entries())if(!Object.hasOwn(p,name))p[name]=drag.value[i]
      const matches=pair=>['cx','cy'].every((name,i)=>{
        const v=p[name]
        return v===pair[i] || typeof v==='string' && v.trim() && Number(v.trim().replace(/px$/i,''))===pair[i]
      })
      check(matches(drag.value) || draft?.id===drag.id && matches(drag.input))
      if (draft?.id===drag.id) [p.cx,p.cy]=drag.value
      node.links={at:drag.id}
    }
    check(node.links?.at===drag.id)
    node.drag={id:drag.id,label:drag.label}
    callbacks.onCommit=drag.onCommit
    delete p.binding
  }
  function useInspect(rows, key, {fallback, pin = true} = {}, site) {
    const ref = slot('inspect', site, () => ({key, pinned:null, peek:null}))
    check(typeof key === 'string' && typeof pin === 'boolean', 'DATA')
    const index = new Map()
    // Only keys cross the boundary. Keep original records (including nested
    // fields) in this realm for display/current, without invoking getters.
    eachRow(rows,row=>{
      const field = Object.getOwnPropertyDescriptor(row,key)
      check(field && Object.hasOwn(field,'value') && isKey(field.value) && !index.has(field.value), 'KEY')
      index.set(field.value,row)
    })
    if (!pin || ref.key !== key || !index.has(ref.pinned)) ref.pinned = null
    if (ref.key !== key || !index.has(ref.peek)) ref.peek = null
    if (ref.peek !== null) previews.add(ref)
    ref.key = key
    const pinned = ref.pinned, current = pinned ?? ref.peek
    const display = current ?? (index.has(fallback) ? fallback : null)
    const status = pinned !== null ? 'fixed' : current !== null ? 'preview' : 'idle'
    const relation = {ref, index, wire:{key, display, current, pinned, status, pin}}
    const result = {
      pinned, status, current:index.get(current) ?? null, display:index.get(display) ?? null,
      bind(item) {
        // A filtered-out record keeps its content and has no inspection
        // actions. Report the mismatch without publishing its key.
        if (!index.has(item)) return {binding:missingBinding}
        const binding = Object.freeze({})
        bindings.set(binding, {relation, item})
        return {binding}
      }
    }
    descriptions.set(result, relation)
    return result
  }
  function connect(node, callbacks, hidden) {
    const p = node.p, id = node.id
    const bound = bindings.get(p.binding)
    const rel = bound?.relation ?? descriptions.get(p.inspect)
    check(rel && (bound ? p.inspect===undefined : p.binding===undefined && Array.isArray(p.data)), 'BINDING')
    const {ref, wire, index} = rel
    const keys = bound ? new Set([bound.item]) : new Set()
    if (!bound) for (const row of p.data) {
      const key = Object.getOwnPropertyDescriptor(row,wire.key)?.value
      check(index.has(key), 'BINDING')
      check(!keys.has(key), 'KEY')
      keys.add(key)
    }
    if (!hidden && !p.disabled && ref.source === id && keys.has(ref.peek)) previews.delete(ref)
    delete p.binding
    p.inspect = bound ? {...wire, item:bound.item} : wire
    callbacks.seek = key => {
      check(keys.has(key), 'KEY')
      ref.peek = key
      ref.source = id
    }
    callbacks.leave = () => {
      if (ref.source === id) ref.peek = null
    }
    if (wire.pin) {
      check(!callbacks.onPress)
      callbacks.pin = key => {
        check(keys.has(key), 'KEY')
        ref.pinned = key
      }
      callbacks.unpin = () => { ref.pinned = ref.peek = null }
    }
  }
  // A matrix with explicit column names has the same meaning as records.
  // Resolve it before inspection, without guessing keys or dropping cells.
  function matrix(rows, columns) {
    check(rows.length<=5000 && Array.isArray(columns) && columns.length && columns.length<=128,'DATA')
    check(rows.length*columns.length<=50000,'BUDGET')
    const names=Array.from(columns,name=>{
      check(typeof name==='string' && name.trim(),'DATA')
      return name
    })
    check(new Set(names).size===names.length,'DATA')
    return Array.from(rows,row=>{
      check(Array.isArray(row) && row.length===names.length,'DATA')
      const result=Object.create(null)
      names.forEach((name,i)=>{
        const cell=Object.getOwnPropertyDescriptor(row,i)?.value
        check(scalar(cell),'DATA')
        result[name]=cell
      })
      return result
    })
  }
  function table(p) {
    const rows = p.data
    check(Array.isArray(rows) && Array.isArray(p.columns) && p.columns.length && p.columns.length <= 128, 'DATA')
    p.data = rows.map(row => ({...row}))
    const seen = new Set()
    const register=name=>{
      check(typeof name === 'string' && !seen.has(name), 'DATA')
      seen.add(name)
    }
    p.columns = Array.from(p.columns,column => {
      // A labelled field uses the existing computed-column projection.
      // Only the display name and scalar cell reach the renderer.
      if (column && typeof column==='object' && (Object.hasOwn(column,'key') ||
          Object.hasOwn(column,'label') || !Object.hasOwn(column,'value'))) {
        const fields = Object.getOwnPropertyDescriptors(column)
        // {name,unit} already describes an ordinary column on the wire.
        // A key without a separate label likewise keeps the field name.
        const direct=Object.hasOwn(fields,'name')
        const allowed=direct?['name','unit']:['key','label','unit']
        check(Object.keys(fields).every(k=>allowed.includes(k) && Object.hasOwn(fields[k],'value')), 'DATA')
        const key=fields[direct?'name':'key']?.value, unit=fields.unit?.value
        check(typeof key==='string' && key.trim(), 'DATA')
        check(unit===undefined || typeof unit==='string', 'DATA')
        if(!Object.hasOwn(fields,'label')){
          register(key)
          return unit===undefined?key:{name:key,unit}
        }
        const label=fields.label.value
        check(typeof label==='string' && label.trim(), 'DATA')
        check(!rows.length || rows.some(row=>Object.getOwnPropertyDescriptor(row,key)?.enumerable), 'DATA')
        column = {name:label,unit,value:row=>{
          const cell = Object.getOwnPropertyDescriptor(row,key)
          return cell?.enumerable ? cell.value : null
        }}
      }
      const name = typeof column === 'string' ? column : column?.name
      register(name)
      if (typeof column === 'string') return name
      check(typeof column.value === 'function', 'DATA')
      rows.forEach((row,i) => {
        const cell = column.value(row)
        const existing = Object.getOwnPropertyDescriptor(row,name)
        check(scalar(cell) && (!existing || existing.value === cell), 'DATA')
        Object.defineProperty(p.data[i], name, {value:cell, enumerable:true})
      })
      return column.unit === undefined ? name : {name,unit:column.unit}
    })
  }
  function mask(p, plot, interval) {
    const fields=interval?[p.x ?? plot.x ?? interval.p.end]:plot.y
    check(plot.values || plot.series || Array.isArray(plot.data) && Array.isArray(fields), 'DATA')
    const values = plot.values ?? (plot.series
      ? plot.series.flatMap(s => s.values)
      : plot.data.flatMap(row => fields.map(field => Object.getOwnPropertyDescriptor(row,field)?.value ?? null)))
    const where = p.where
    check(typeof where === 'function')
    p.where = [...new Set(numbers(values))].filter(n => {
      const show = where(n)
      check(typeof show === 'boolean')
      return show
    })
  }

  // Keys are scoped per siblings array and retain their primitive type. Reuse
  // only the immediately preceding generation. A removed child never revives.
  function instance(identity, geometry) {
    let old = prior.get(identity)
    // A draft may reposition its own track as a function of the input.
    // A committed change still retires the old target and its queued events.
    if (old && old.geometry !== geometry && !(draft && old.slots[0]?.id === draft.id)) old = undefined
    const slots=old?.slots ?? []
    const item = {id:old?.id ?? 'n'+ ++serial, slots:draft || staged ? slots.map(s=>s.kind==='inspect'?{...s}:s) : slots, index:0, fresh:!old}
    if (geometry !== undefined) item.geometry = geometry
    next.set(identity, item)
    return item
  }
  function invoke(item, fn, props) {
    owner = item
    const value = fn(props)
    owner = null
    check(item.slots.length === item.index, 'HOOK')
    return value
  }
  const jsx = new WeakSet(), shapes = new Set(leaves)
  function h(tag, p, ...k) {
    const node = {tag,p,k}
    jsx.add(node)
    return node
  }
  // A Theme may wrap zero, one or several layout items. Look through it
  // when deciding whether a local array result needs a box, keeping the
  // actual color scopes and identities intact.
  function needsBox(items,minimum=2) {
    let count=0, block=false
    function visit(n) {
      if (typeof n==='object') {
        if (n.tag==='Theme') return n.k.some(visit)
        if (blocks.includes(n.tag)) block=true
      }
      count++
      return block && count>=minimum
    }
    return items.some(visit)
  }
  function expand(items, parent, hidden, depth) {
    check(depth <= 48, 'BUDGET')
    const out = [], keys = new Set()
    let i = 0
    for (const item of items) {
      check(++count <= 4096, 'BUDGET')
      const pos = i++
      if (item == null || typeof item === 'boolean') continue
      if (scalar(item)) { out.push(item); continue }
      if (Array.isArray(item)) {
        out.push(...expand(item, parent+'.'+pos, hidden, depth+1))
        continue
      }
      check(jsx.has(item), 'CHILD')
      const {tag,k:own} = item
      const {__liveSite:site, __liveDef:def, __liveProse:prose, key, children:forwarded, ...p} = item.p || {}
      // Nested JSX overrides a wrapper's spread props. A single supplied
      // expression stays one value, even when it is an array or undefined.
      let k = own.length || !Object.hasOwn(item.p,'children') ? own : [forwarded]
      if (key !== undefined) {
        check(isNodeKey(key) && !keys.has(key), 'KEY')
        keys.add(key)
      }
      const local = typeof tag === 'function'
      check(def === undefined || local, 'NAME')
      // Shapes have no hook slots of their own. Match their typed key even
      // when inspection is toggled, but keep the drag owner's identity below.
      // Only the last field may contain arbitrary text.
      const leaf = shapes.has(tag) && !handles.has(p.binding) &&
        parent+'|'+tag+'|'+(key===undefined ? site+'.'+pos : typeof key+key)
      if (leaf && depth<48 && p.binding===undefined && p.inspect===undefined &&
          !('onPress' in p || 'onChange' in p || 'onCommit' in p || 'onDrop' in p)) {
        // Passive geometry still follows linked points and expands text runs.
        // The Worker verifies the same full tree before exposing any frame.
        const entry = prior.get(leaf) ?? {id:'n'+ ++serial}
        next.set(leaf,entry)
        const node = {id:entry.id,tag,p,k:[],events:[]}
        if (p.at || p.a || p.b) link(node,{})
        if (k.length) node.k=expand(k,entry.id,hidden,depth+1)
        out.push(node)
        continue
      }
      if (tag==='Value' && Object.hasOwn(p,'value')) {
        check(!k.length,'CHILD')
        k = [p.value]
        delete p.value
      }
      if ((tag==='Text'||tag==='Value') && Object.hasOwn(p,'muted')) {
        check(typeof p.muted==='boolean' && !Object.hasOwn(p,'tone') && !Object.hasOwn(p,'color'))
        if (p.muted) p.tone='muted'
        delete p.muted
      }
      if ((tag==='Checkbox' || tag==='Switch') && Object.hasOwn(p,'checked')) {
        check(!Object.hasOwn(p,'value') && typeof p.checked==='boolean')
        p.value=p.checked
        delete p.checked
      }
      if ((tag==='Checkbox'||tag==='Switch') && k.length) {
        check(!Object.hasOwn(p,'label') && k.every(v=>typeof v==='string'||finite(v)), 'CHILD')
        p.label=k.join('').trim()
        check(p.label,'CHILD')
        k=[]
      }
      // This is a guest callback alias. It receives no browser Event and
      // cannot supply a DOM event handler or coexist with a second action.
      if ((tag==='Press'||tag==='Group') && Object.hasOwn(p,'onClick')) {
        check(!Object.hasOwn(p,'onPress') && typeof p.onClick==='function')
        p.onPress=p.onClick
        delete p.onClick
      }
      const flag=tag==='Checkbox'?'value':tag==='Disclosure'?'open':null
      const independent=flag && !Object.hasOwn(p,flag)
      if (flag) check(independent ? !Object.hasOwn(p,'onChange') : p.disabled===true || Object.hasOwn(p,'onChange'))
      // Keep the scene, binding kind and value domain stable even in a draft.
      const geometry = tag==='Handle' ? JSON.stringify([p.from,p.to,p.center,p.radius]) : undefined
      const identity = leaf || JSON.stringify([parent, local ? [def,tag.name] : tag, key,
        key === undefined ? [site,pos] : null, tag==='Scene' ? p.box ?? p.viewBox : handles.get(p.binding)?.id,
        tag==='Handle' ? [Array.isArray(p.value),p.from!==undefined,p.min,p.max,p.step,p.angles] :
        !local && (tag==='Box'||tag==='Surface'||tag==='Group') ? [p.drag,p.dropGroup] : independent ? flag : null])
      const entry = instance(identity,geometry), id = entry.id
      // The usual keyed component slot survives streaming and reordering.
      // Switching ownership retires the previous control and its events.
      if (independent) [p[flag],p.onChange]=invoke(entry,()=>useState(false,tag))
      if (local) {
        const {layout, ...fields} = p
        if (k.length) fields.children = k.length===1 ? k[0] : k
        const children = invoke(entry, tag, fields)
        const result = expand([children],id,hidden,depth+1)
        // An ordinary multi-block return is a single layout item. Explicit
        // Fragments and array expressions authored by the parent stay flat.
        if (Array.isArray(children) && needsBox(result)) {
          out.push({id,tag:'Box',p:layout ? {layout} : {},k:result,events:[]})
        } else {
          if (layout !== undefined) {
            check(result.length===1 && result[0].p && result[0].p.layout===undefined)
            result[0].p.layout=layout
          }
          out.push(...result)
        }
        continue
      }
      if (tag === 'Fragment') {
        check(p.layout === undefined)
        out.push(...expand(k,id,hidden,depth+1))
        continue
      }
      const node = {id,tag,p,k:[],events:[]}
      if(tag==='Handle'){
        node.k=expand(k,id,hidden,depth+1)
        handle(node,entry,hidden,site)
        out.push(node)
        continue
      }
      const callbacks = Object.create(null)
      for (const name of ['onChange','onCommit','onPress','onDrop']) {
        if (!Object.hasOwn(p,name)) continue
        check(typeof p[name] === 'function')
        callbacks[name] = p[name]
        delete p[name]
      }
      if (p.binding===missingBinding) {
        unbound = true
        delete p.binding
        // A group label alone names the record. Without that record it
        // must not turn a passive drawing into a broken button.
        if (tag==='Group' && !callbacks.onPress && p.drag===undefined && !callbacks.onDrop) delete p.label
      }
      if (p.drag!==undefined || callbacks.onDrop) {
        check(tag==='Group'||tag==='Box'||tag==='Surface')
        check(p.drag===undefined || isKey(p.drag),'KEY')
        check(typeof p.label==='string' && p.label.trim() && p.label.length<=160)
        check(p.binding===undefined && p.inspect===undefined && p.selected===undefined && !callbacks.onPress && !callbacks.onCommit)
      } else if (tag==='Box'||tag==='Surface') {
        check(p.label===undefined && p.disabled===undefined)
      } else if (tag==='Group' && (callbacks.onPress || p.selected!==undefined || p.disabled!==undefined ||
          p.label!==undefined && !bindings.has(p.binding))) {
        // Check before hiding callbacks in closed or disabled regions.
        check(callbacks.onPress && p.inspect===undefined &&
          (p.binding===undefined || bindings.get(p.binding)?.relation.wire.pin===false))
        check(p.selected===undefined || typeof p.selected==='boolean')
        check(p.disabled===undefined || typeof p.disabled==='boolean')
      }
      if (tag==='Plot'||tag==='LineChart') {
        // Explicit fields identify a row series. Pass it through the same
        // validation, inspection and column projection as data.
        if (p.x!==undefined && p.y!==undefined && p.values!==undefined) {
          check(p.data===undefined && p.series===undefined,'DATA')
          p.data=p.values
          delete p.values
        }
        if(typeof p.y==='string')p.y=[p.y]
      }
      // Without explicit fields a numeric list is the same as values.
      // Resolve the empty case after seeing any interval layer.
      const unnamed=(tag==='Plot'||tag==='LineChart') && p.x===undefined && p.y===undefined &&
        p.series===undefined && p.values===undefined && p.inspect===undefined && Array.isArray(p.data)
      const first=unnamed && Object.getOwnPropertyDescriptor(p.data,0)?.value
      const sequence=unnamed && (!p.data.length || first===null || finite(first))
      if (sequence) {
        p.values=p.data
        delete p.data
      } else if (tag==='Table' && Array.isArray(p.data) && Array.isArray(Object.getOwnPropertyDescriptor(p.data,0)?.value)) {
        p.data=matrix(p.data,p.columns)
      } else if (p.data !== undefined) records(p.data)
      if (tag!=='SvgAnimate' && p.values !== undefined) numbers(p.values)
      if (p.series !== undefined) {
        check(Array.isArray(p.series),'DATA')
        p.series=Array.from(p.series,s=>{
          check(s && typeof s==='object','DATA')
          const name=Object.getOwnPropertyDescriptor(s,'name')?.value
          const values=Object.getOwnPropertyDescriptor(s,'values')?.value
          check(typeof name==='string','FIELD')
          numbers(values)
          return {name,values}
        })
      }
      if (p.at || p.a || p.b || p.binding) link(node,callbacks)
      if (p.inspect!==undefined || p.binding!==undefined) connect(node,callbacks,hidden)
      // Join against the original keys, before a computed column can create
      // a property with the same display name as a missing key.
      if (tag === 'Table') table(p)
      if (p.asset != null) {
        const ref = assets.get(p.asset)
        check(ref, 'ASSET')
        if (tag === 'Icon') { check(ref.name && !p.name, 'ASSET'); p.name = ref.name; delete p.asset }
        else { check(tag === 'Image' && ref.src, 'ASSET'); p.asset = ref.src }
      }
      if (p.share !== undefined || p.dropGroup !== undefined) node.site = site
      // A linked quantity can move beyond a local scale. Keep its real value
      // and withdraw this control's authority until it comes back in range.
      if((tag==='Slider'||tag==='NumberField') && finite(p.value) && getSetter(callbacks.onChange)?.value===p.value &&
          (p.disabled===undefined||p.disabled===false)){
        const min=p.min??(tag==='Slider'?0:-Infinity),max=p.max??(tag==='Slider'?100:Infinity)
        // Decimal strings are normalized and validated by the Worker. Only
        // compare primitive bounds here, without invoking object coercions.
        if((typeof min==='number'||typeof min==='string') && (typeof max==='number'||typeof max==='string') &&
          (p.value<min||p.value>max))p.disabled=true
      }
      if (tag === 'Value') check(k.length === 1 && (k[0] === null || Number.isFinite(k[0]) ||
        typeof k[0] === 'string' && p.digits===undefined), 'CHILD')
      if (!hidden && !p.disabled && !p.readOnly) {
        node.events = Object.keys(callbacks)
        if (node.events.length) actions.set(id, callbacks)
      }
      node.k = expand(k,id,hidden || (tag === 'Disclosure' && !p.open),depth+1)
      if (tag==='Group' && callbacks.onPress) {
        // A single direct text child can name the button, even when it came
        // from a component. Do not guess amongst several labels or shapes.
        if (p.label===undefined) {
          const titles=node.k.filter(c=>c.tag==='SvgTitle')
          const labels=titles.length?titles:node.k.filter(c=>c.tag==='Label')
          if (labels.length===1) {
            const text=n=>typeof n==='object'?n.k.map(text).join(''):String(n)
            p.label=text(labels[0]).trim()
          }
        }
        check(typeof p.label==='string' && p.label.trim() && p.label.length<=160)
      }
      if (tag==='Plot'||tag==='LineChart') {
        const interval=node.k.find(c=>c.tag==='IntervalMark')
        // A list of coordinate pairs needs no extra axis mapping. Do not
        // infer from column order or apply this to a timeline.
        if (!interval && p.x===undefined && p.y===undefined && p.data?.length &&
            p.data.every(row=>Object.hasOwn(row,'x') && Object.hasOwn(row,'y'))) {
          p.x='x'
          p.y=['y']
        }
        if (sequence && !p.values.length && interval) {
          p.data=p.values
          delete p.values
        }
        for(const c of node.k)if(c.p?.where!=null)mask(c.p,p,interval)
      }
      if(p.data!=null)project(node)
      // An interpolation can resolve to a block. Unwrap only an implicit
      // paragraph, leaving explicitly authored Text subject to inline rules.
      if ((tag==='Paragraph' || tag==='Text' && prose) && needsBox(node.k,1)) out.push(...node.k)
      else out.push(node)
    }
    return out
  }

  return {
    // The Worker decides whether a newly appended program can replace the
    // active one. Keep the actual hooks and callbacks, not a JSON replay of
    // user input. A rejected tail must not install even a single new action.
    install(factory) {
      // The very first Scene can also need rollback while a later <defs>
      // is still in flight. Keep the empty initial render as a safe baseline.
      staged={root,prior,actions,dragInputs,saved:new Map(),copies:new WeakMap()}
      dragInputs=new Map()
      root = factory({h, useState, useInspect, useDrag, data, asset, task})
    },
    accept() { staged=null },
    rollback() {
      check(staged,'PROTOCOL')
      for(const [state,value] of staged.saved)state.value=value
      ;({root,prior,actions,dragInputs}=staged)
      next=owner=staged=null
      previews.clear()
    },
    act(json) {
      const {target,kind,value} = JSON.parse(json)
      const action = actions.get(target)?.[kind]
      check(action, 'PROTOCOL')
      if (kind.startsWith('on')) {
        timers.clear()
        editable = true
      }
      const result = action(value)
      if (result instanceof Promise) result.catch(() => { failed = true })
    },
    wake(id) {
      const timer = timers.get(id)
      check(timer, 'PROTOCOL')
      timers.delete(id)
      editable = true
      timer.resolve()
    },
    cancel() { timers.clear() },
    snapshot(json) {
      if (!json) {
        dragInputs.clear()
        return this.render()
      }
      const {id,value}=parse(json)
      check(dragInputs.has(id),'PROTOCOL')
      const saved={prior,actions}
      draft={__proto__:null,id,...dragInputs.get(id),point:Object.freeze(value),copies:new WeakMap()}
      try {
        if(hasOwn(draft,'project'))draft.point=draft.project(draft.point)
        return this.render()
      } finally {
        prior=saved.prior
        actions=saved.actions
        next=owner=draft=null
        previews.clear()
      }
    },
    render() {
      editable = false
      check(!failed, 'EXEC')
      let tree
      for (let pass=0;pass<2;pass++) {
        unbound = false
        count = 0
        next = new Map()
        actions = new Map()
        tree = expand(invoke(instance('root'), root.render), 'root', false, 1)
        prior = next
        // A transient hover belongs to its active source. Recalculate the
        // dependent summary before publishing if the source disappeared.
        if (!previews.size) break
        for (const ref of previews) ref.peek=null
        previews.clear()
      }
      return JSON.stringify({tree, unbound:unbound || undefined, timers:[...timers].map(([id,t]) => [id,t.ms])}, (_, v) => {
        if (typeof v === 'number' ? !finite(v) : typeof v === 'function') throw 'PROP'
        return v
      })
    }
  }
}
