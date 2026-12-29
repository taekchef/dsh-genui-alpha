import { newQuickJSWASMModuleFromVariant, newVariant } from 'quickjs-emscripten-core'
import variant from '@jitl/quickjs-wasmfile-release-sync'
import { compile } from './compiler.js'
import { specs } from './catalog.js'
import { guest } from './guest.js'
import { accepts, dragKey, verifyTree } from './runtime-check.js'

const messages = {
  BUDGET:'计算或显示内容超出限额，请缩小范围后重试。',
  EXEC:'片段计算失败，请检查表达式与回调。',
  SYNTAX:'片段语法不完整。', NAME:'组件名称无效。', CHILD:'组件内的内容不符合要求。',
  PROP:'请检查组件的属性、取值和范围。', KEY:'键须唯一，记录标识须为非空文字或安全整数。',
  FIELD:'找不到所需字段，请检查列名和每条记录的横坐标。',
  BOUNDS:'拖动范围需要固定坐标，请给 Scene 指定 viewBox 或同时写出 width 和 height。',
  SERIES:'图表系列重名，请给各系列不同的名称，或去掉重复的字段。',
  BINDING:'查值目标与数据集不匹配，请检查绑定的记录键。',
  DATA:'请检查数据、字段和数值类型。', HOOK:'状态声明的位置或顺序发生变化。',
  ASSET:'无法读取该图片或图标。', SHARE:'附带字段须直接声明且不能重名。',
  PROTOCOL:'当前交互已失效，请重置视图。', SOURCE:'回答中断或已被改写，保留最后一次显示。'
}
const check = (ok, code='PROTOCOL') => { if (!ok) throw Object.assign(new Error(code),{code}) }
const bytes = text => new TextEncoder().encode(text).length
// Only authoring errors in an appended candidate can be rolled back.
// Source changes, execution limits, sharing and protocol faults stay terminal.
const recoverable = new Set(['SYNTAX','NAME','CHILD','PROP','KEY','DATA','FIELD','BINDING','BOUNDS','SERIES','EXEC','HOOK','ASSET'])
function diagnostic(err) {
  const code=Object.hasOwn(messages,err?.code) ? err.code : 'EXEC'
  // No guest exception text or values may escape. Compiler diagnostics
  // carry bounded, source-free text with a location.
  const message=err instanceof SyntaxError && err.at ? err.message.slice(0,200) : messages[code]
  return {code,message}
}

// Keep the private dispatcher on an owned handle, outside the guest global.
// Even errors cross this boundary only as predefined codes. In particular,
// never dump a guest exception object or run an authored function in JS here.
async function engine(wasm) {
  const mod = await newQuickJSWASMModuleFromVariant(newVariant(variant,{wasmBinary:wasm}))
  const rt = mod.newRuntime()
  rt.setMemoryLimit(16*1024*1024)
  rt.setMaxStackSize(384*1024)
  // A cold WASM context and the fixed dispatcher can contend with layout
  // during startup. install() starts a separate budget before any answer runs.
  let deadline=performance.now()+2000, jobs=0
  rt.setInterruptHandler(()=>performance.now()>deadline)
  const ctx=rt.newContext()
  function unwrap(result) {
    if (!result.error) return result.value
    const error=result.error
    let code
    try {
      if (ctx.typeof(error)==='string') code=ctx.getString(error)
    } finally { error.dispose() }
    if (performance.now()>deadline) code='BUDGET'
    check(false,Object.hasOwn(messages,code)?code:'EXEC')
  }
  const blocks=Object.keys(specs).filter(name=>specs[name].result==='block')
  const leaves=Object.keys(specs).filter(name=>specs[name].family==='scene' &&
    ['none','svgExtras','svgText'].includes(specs[name].children))
  const app=unwrap(ctx.evalCode('('+guest+')('+JSON.stringify(blocks)+','+JSON.stringify(leaves)+')'))
  function invoke(method,arg) {
    let value
    try {
      value=unwrap(ctx.callMethod(app,method,arg ? [arg] : []))
      if (method === 'snapshot') {
        check(ctx.typeof(value)==='string')
        const json=ctx.getString(value)
        check(bytes(json)<=2*1024*1024,'BUDGET')
        return JSON.parse(json)
      }
    } finally {
      value?.dispose()
      arg?.dispose()
    }
  }
  function drain() {
    while (rt.hasPendingJob()) {
      check(performance.now()<=deadline && jobs<256,'BUDGET')
      jobs+=unwrap(rt.executePendingJobs(Math.min(32,256-jobs)))
    }
  }
  return {
    install({code,maps}) {
      deadline=performance.now()+200
      jobs=0
      // The only executable text received here is compiler output, evaluated
      // inside this QuickJS realm. Inputs and table values are always data.
      const factory=unwrap(ctx.evalCode('({h,useState,useInspect,useDrag,asset,data,task})=>({render:'+code+',maps:'+maps+'})'))
      invoke('install',factory)
    },
    accept() { invoke('accept') },
    rollback() { invoke('rollback') },
    act(event) {
      deadline=performance.now()+50
      jobs=0
      invoke('act',ctx.newString(JSON.stringify(event)))
    },
    wake(id) {
      deadline=performance.now()+50
      invoke('wake',ctx.newNumber(id))
    },
    cancel() {
      deadline=performance.now()+50
      invoke('cancel')
    },
    snapshot(draft) {
      if (draft) {
        deadline=performance.now()+50
        jobs=0
      }
      drain()
      const result=invoke('snapshot',draft && ctx.newString(JSON.stringify(draft)))
      drain()
      return result
    },
    dispose() {
      app.dispose()
      ctx.dispose()
      rt.dispose()
    }
  }
}

// One dedicated Worker per fragment, scoped for its entire lifetime by its
// owning plugin instance. Never address a different instance by a guest id.
export async function createRuntime(wasm,send) {
  const vm=await engine(wasm)
  let disposed=false, program, prefix='', checked='', sourceRev=0, frameRev=0, throughSeq=0
  let inFlight=false, pending, current=new Map(), latest, hasField=false
  const invalidated=new Set(), delays=new Map(), revoked=new Map()
  let action, expires, partial
  function cancel() {
    for (const timer of delays.values()) clearTimeout(timer)
    delays.clear()
    action=undefined
  }
  function dispose() {
    if (disposed) return
    disposed=true
    cancel()
    vm.dispose()
  }
  function fault(err) {
    try { dispose() } finally { send({type:'fault',...diagnostic(err)}) }
  }
  function schedule(timers) {
    check(Array.isArray(timers) && timers.length<=8,'BUDGET')
    if (!timers.length) { cancel(); return }
    if (!action || !current.get(action.target)?.events.includes(action.kind)) {
      cancel()
      vm.cancel()
      return
    }
    for (const [id,ms] of timers) {
      check(Number.isSafeInteger(id) && Number.isInteger(ms) && ms>=0 && ms<=30000,'BUDGET')
      if (delays.has(id)) continue
      check(delays.size<8 && performance.now()+ms<=expires,'BUDGET')
      const handle=setTimeout(()=>{
        if (disposed || delays.get(id)!==handle) return
        delays.delete(id)
        try {
          if (performance.now()>expires) {
            cancel()
            vm.cancel()
            return
          }
          vm.wake(id)
          snapshot()
        } catch (e) { fault(e) }
      },ms)
      delays.set(id,handle)
    }
  }
  function publish() {
    if (inFlight || !pending) return
    const frame={...pending,frameRev:++frameRev,invalidated:[...invalidated],hasField}
    pending=undefined
    invalidated.clear()
    inFlight=true
    send({type:'frame',frame})
  }
  function readFrame(candidate) {
    const {tree,timers,unbound}=vm.snapshot()
    const index=verifyTree(tree,candidate.shares,candidate.placements,candidate.streaming)
    return {tree,timers,index,unbound:unbound===true}
  }
  function snapshot(event,{tree,timers,index,unbound}=readFrame(program)) {
    hasField ||= index.hasField
    // Even a frame coalesced away must revoke stale selections. A control's
    // own new input is still checked against the native commit by the host.
    for (const [id,old] of current) {
      const node=index.nodes.get(id)
      // An old queued gesture cannot regain validity if a control is
      // hidden then shown between two paints.
      if (old.events.some(kind=>!node?.events.includes(kind)) || dragKey(old)!==dragKey(node)) {
        revoked.set(id,frameRev+1)
        if (old.drag || dragKey(old)!==undefined || old.events.includes('onDrop')) invalidated.add(id)
      }
      if (!old.p.share) continue
      const direct=event?.target===id && event.kind==='onChange' && node?.p.value===event.value
      if (!node?.events.includes('onChange') || node.p.share!==old.p.share ||
          (!direct && node.p.value!==old.p.value)) invalidated.add(id)
    }
    current=index.nodes
    schedule(timers)
    latest={tree,unbound}
    pending={...latest,sourceRev,throughSeq}
    publish()
  }
  function source(m) {
    check(Number.isSafeInteger(m.sourceRev) && m.sourceRev>sourceRev)
    sourceRev=m.sourceRev
    check(m.phase!=='stopped' && typeof m.body==='string' && m.body.startsWith(prefix),'SOURCE')
    // Every candidate up to this point was either tried or superseded.
    // A changed tail invalidates the shortcut, not the committed prefix.
    let next, frame, installed=false
    try {
      next=compile(m.body,m.phase,program?.length,m.body.startsWith(checked)?checked.length:0)
      checked=m.phase==='open'?m.body.replace(/\r$/,''):''
      if (!next) {
        if (partial && !m.body.slice(prefix.length).trim()) partial=undefined
        return
      }
      if (program) {
        // A later Markdown parse must not reinterpret committed sites.
        check(program.sites.every((site,i)=>{
          const s=next.sites[i]
          return s && site.name===s.name && site.start===s.start && site.end===s.end
        }),'SOURCE')
      }
      next.streaming=m.phase==='open'
      // Closing an open layout can just confirm its existing children.
      if (!next.streaming || next.code!==program?.code) {
        vm.install(next)
        installed=true
        frame=readFrame(next)
      }
    } catch (err) {
      // A complete layer can precede its definitions. Wait without exposing
      // dangling references or replacing the current interaction handlers.
      if(installed && m.phase==='open' && err?.missingDefinition) {
        vm.rollback()
        return
      }
      if (!program?.streaming || !m.body.slice(prefix.length).trim() || !recoverable.has(err?.code)) throw err
      if (installed) vm.rollback()
      partial=diagnostic(err)
      return
    }
    if (installed) vm.accept()
    program=next
    prefix=m.body.slice(0,next.length).trimEnd()
    partial=undefined
    if (frame) snapshot(undefined,frame)
  }
  // A preview has no edit sequence, callbacks, timer scheduling, authority to
  // attach a value, or persistent action table. Only committed frames get ACKs.
  function preview({frameRev:base,request,target,value}) {
    const response={type:'preview',request,frameRev:base,target}
    const node=current.get(target)
    if (base===frameRev && !inFlight && !revoked.has(target) && node?.drag && accepts(node,'onCommit',value)) {
      try {
        const {tree}=vm.snapshot({id:node.drag.id,value})
        const index=verifyTree(tree,program.shares,program.placements,program.streaming)
        const next=index.nodes.get(target)
        // If a temporary formula is undefined or removes the handle, keep
        // the fast local geometry and let the user move past that position.
        if (next?.drag?.id===node.drag.id && accepts(next,'onCommit',value)) response.tree=tree
      } catch { /* A failed speculative render must not end the gesture. */ }
    }
    send(response)
  }
  function input(event,placement) {
    check(event && event.seq===throughSeq+1)
    throughSeq=event.seq
    const drop=event.kind==='onDrop'
    const node=current.get(event.target)
    // A separate trusted envelope is only created after both ends of a
    // reader-initiated same-reply placement pass the parent's current checks.
    const allowed=placement ? !partial && drop && event.value===null && !hasField &&
      node?.events.includes('onDrop') && node.p.dropGroup && node.p.dropGroup===placement.group &&
      typeof placement.key==='string' && placement.key.length<=128 && placement.key.trim() :
      accepts(node,event.kind,event.value,current)
    if (!allowed || revoked.has(event.target) || drop && revoked.has(event.value)) {
      // Advance the edit watermark so a rejected native draft can clear.
      // Do not re-run guest logic on a rejected action.
      if (latest) {
        pending={...latest,sourceRev,throughSeq}
        publish()
      }
      return true
    }
    if (event.kind.startsWith('on')) {
      cancel()
      action=event
      expires=performance.now()+30050
    }
    vm.act({target:event.target,kind:event.kind,value:drop ? placement?.key ?? dragKey(current.get(event.value)) : event.value})
    snapshot(event)
    return false
  }
  function receive(message) {
    if (disposed) return
    try {
      let rejected=false
      switch (message.type) {
        case 'source': source(message); break
        case 'preview': return preview(message)
        case 'event': rejected=input(message.event,message.placement); break
        case 'ack':
          check(inFlight && message.frameRev===frameRev)
          for (const [id,until] of revoked) if (until<=frameRev) revoked.delete(id)
          inFlight=false
          return publish()
        case 'dispose': return dispose()
        default: check(false)
      }
      send({type:'idle',sourceRev,throughSeq,rejected,partial})
    } catch (e) { fault(e) }
  }
  return {receive,dispose}
}
