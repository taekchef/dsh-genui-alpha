import { liveTheme } from './live-theme.js'
import { size } from '../shared/protocol.js'
import { checkpoints, livePath, maxSource } from '../shared/live.js'
import { accepts } from '../live/runtime-check.js'
import { validateTree } from '../live/validate.js'
import { receipts } from './receipts.js'
import { placements } from './placements.js'

const {id,files} = __LIVE_MANIFEST__
const base = livePath+id+'/'
const assets = new Map()
const decoder = new TextDecoder()
export async function liveConfig() {
  // The client caches the result for the page. Retry a transient read once,
  // never a disabled, mismatched or malformed configuration.
  for (let attempt=0;attempt<2;attempt++) {
    try {
      const res = await fetch(livePath+'config',{cache:'no-store',signal:AbortSignal.timeout(5000)})
      if ([500,502,503,504].includes(res.status)) continue
      if (!res.ok) return
      const config = await res.json()
      if (config?.id!==id || config.read!==true) return
      return {share:config.share===true}
    } catch (error) {
      if (error instanceof SyntaxError) return
    }
  }
}
async function read(name,mime) {
  const res = await fetch(base+name,{signal:AbortSignal.timeout(9500),redirect:'error'})
  const file = files[name]
  if (!res.ok || res.headers.get('content-type')?.split(';')[0]!==mime) throw Error('资源不可用')
  const bytes = await res.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256',bytes)
  if (bytes.byteLength!==file.bytes || btoa(String.fromCharCode(...new Uint8Array(digest)))!==file.hash) {
    throw Error('资源版本不匹配')
  }
  return name==='renderer.js' ? decoder.decode(bytes) : bytes
}
function resource(name,mime) {
  if (!assets.has(name)) assets.set(name, read(name,mime)
    .catch(error=>{assets.delete(name);throw error}))
  return assets.get(name)
}

function display(script,channel) {
  const csp = "default-src 'none'; script-src 'sha256-"+files['renderer.js'].hash+
    "'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; connect-src 'none'"
  return '<!doctype html><html lang="zh" data-channel="'+channel+'"><head><meta charset="utf-8">'+
    '<meta http-equiv="Content-Security-Policy" content="'+csp+'"></head><body>'+
    '<main id="root"></main><script>'+script+'</script></body></html>'
}
const check = ok=>{if (!ok) throw Error('视图通信已中断')}

// Scope is implicit in the instance's private Worker and MessagePort. The
// frame gets only checked snapshots. The Worker never gets the page's port.
export function liveSession(stage,ui) {
  let worker, frame, port, renderer, booted=false, logicReady=false, ready=false, dead=false
  let source, sourceRev=0, sentPrefix='', seq=0, shown, painting, acknowledged=0
  let watchdog, paintTimer, startup, timer, last=0, dirty=false, working=0, request=0
  const pending = new Map()
  const edits = receipts(ui.offer,ui.revoke)
  let channel, replay=false, partial=''
  let moving, previewPort
  const relay=placements(ui.row,()=>stable()?shown:null,offer=>port?.postMessage({type:'offer',offer}))

  function release() {
    dead=true
    relay.clear()
    clearTimeout(startup)
    clearTimeout(watchdog)
    clearTimeout(paintTimer)
    clearTimeout(timer)
    window.removeEventListener('message',attach)
    port?.close()
    worker?.terminate()
    for (const finish of pending.values()) finish(false)
    edits.reset()
  }
  function fail(message) {
    if (dead) return
    release()
    if (frame) frame.inert=true
    ui.fail(message,!!shown)
  }
  function guard(fn) {
    return e=>{
      if (dead) return
      try {fn(e.data)}
      catch(error) {fail(error.message?.startsWith('视图的') ? error.message : '视图通信已中断，请重置后重试')}
    }
  }
  // Guest computation and delivery to the trusted iframe have independent
  // clocks. A queued paint receipt must not spend the next action's budget.
  function deadline(progress=false) {
    if (progress || !working) {
      clearTimeout(watchdog)
      watchdog=0
    }
    if (working && logicReady) watchdog ||= setTimeout(()=>fail('视图响应超时，已停止计算'),2000)
  }
  function paint(f,resumeSeq) {
    port.postMessage({type:'paint',frame:f,seq:resumeSeq})
    paintTimer=setTimeout(()=>fail('视图绘制超时，请重置后重试'),6000)
  }
  function post(m) {
    if (working>=128) return fail('操作积压过多，已停止计算')
    working++
    worker.postMessage(m)
    deadline()
  }
  function sendSource() {
    clearTimeout(timer)
    timer=0
    // Only the latest cumulative source is needed while the previous frame
    // is in flight. Input events still go straight to the Worker, in order.
    if (!booted || !dirty || dead || working || painting || replay) return
    if (source.phase==='open') {
      // An unfinished tail can't change the Worker program. Don't let a
      // stream of such tails delay the first potentially renderable block.
      const end=checkpoints(source.body)[0] ?? 0
      // Markdown removes the last LF when the closing fence first becomes
      // recognizable. Until its own newline arrives this is still "open".
      // No new content can be committed, but do send the final closed body.
      if (end===sentPrefix.length && source.body.startsWith(sentPrefix) ||
          sentPrefix===source.body+'\n') {
        dirty=false
        return
      }
      if (sourceRev && performance.now()-last<125) {
        timer=setTimeout(sendSource,126+last-performance.now())
        return
      }
      sentPrefix=source.body.slice(0,end)
    }
    last=performance.now()
    dirty=false
    post({type:'source',sourceRev:++sourceRev,body:source.body,phase:source.phase})
  }
  function loading() {
    clearTimeout(startup)
    if (!logicReady || !ready) startup=setTimeout(()=>fail('本地视图加载超时'),10000)
  }
  function notice(){
    const message=partial ? (source.phase==='open' ? '后续内容仍在生成，已显示的部分可以继续操作。' :
      '只显示了部分内容，仍可在这里操作。'+partial) :
      shown?.frame.unbound ? '有些项目没有匹配到记录，无法联动。' : ''
    ui.notice?.(message,!!partial)
  }
  function logic(m) {
    if (m.type==='fault') return fail(String(m.message).slice(0,240))
    if (m.type==='ready') {
      check(booted && !logicReady)
      logicReady=true
      loading()
      return deadline()
    }
    if (m.type==='preview'){
      check(working>0)
      working--
      let tree
      if (moving===m.target && m.frameRev===acknowledged && !painting && m.tree) {
        // Never install speculative nodes as the authoritative action table.
        try {validateTree(m.tree);tree=m.tree} catch { /* Keep the last good view. */ }
      }
      if (port && previewPort===port)port.postMessage({...m,tree})
      previewPort=undefined
      deadline(true)
      return sendSource()
    }
    if (m.type==='idle') {
      check(working>0)
      working--
      if (m.rejected) edits.reset()
      const warning=m.partial ? String(m.partial.message).slice(0,240) : ''
      if (warning!==partial || (warning && m.sourceRev===sourceRev && source.phase==='closed')) {
        if (!partial && warning) {
          relay.clear()
          edits.reset()
        }
        partial=warning
        notice()
      }
      if(stable())relay.sync()
      deadline(true)
      return sendSource()
    }
    check(m.type==='frame' && !painting)
    const f=m.frame
    check(f.frameRev===acknowledged+1 && f.sourceRev>0 && f.sourceRev<=sourceRev &&
      f.throughSeq>=0 && f.throughSeq<=seq && Array.isArray(f.invalidated) && typeof f.hasField==='boolean')
    painting={frame:f,nodes:validateTree(f.tree)}
    if (ready && !replay) paint(f)
    deadline(true)
  }
  function stable() {
    return !dead && !partial && ready && !replay && !moving && source?.settled && !dirty && !painting && !working &&
      shown?.frame.sourceRev===sourceRev && shown.frame.throughSeq===seq && ui.visible()
  }
  function present(m) {
    switch (m.type) {
      case 'ready':
        check(!ready)
        ready=true
        theme()
        if (painting || shown) {
          replay=!painting
          paint((painting||shown).frame,seq)
        }
        return loading()
      case 'height': return resize(m.px)
      case 'painted':
        check(m.frameRev===(replay ? acknowledged : painting?.frame.frameRev) && Array.isArray(m.eligible))
        clearTimeout(paintTimer)
        resize(m.px)
        if (replay) {
          replay=false
          if (painting) return paint(painting.frame)
          relay.sync()
          return sendSource()
        }
        shown=painting
        painting=undefined
        acknowledged=m.frameRev
        worker.postMessage({type:'ack',frameRev:acknowledged})
        ui.painted()
        notice()
        edits.painted(shown.frame,shown.nodes,m.eligible)
        relay.sync(shown.frame.invalidated)
        return sendSource()
      case 'preview': {
        const n=shown?.nodes.get(m.target)
        if (working || painting || m.frameRev!==acknowledged || !n?.drag ||
            !accepts(n,'onCommit',m.value) || !ui.visible()){
          port.postMessage({type:'preview',request:m.request,frameRev:m.frameRev})
          return
        }
        previewPort=port
        moving=m.target
        post({type:'preview',request:m.request,frameRev:m.frameRev,target:m.target,value:m.value})
        return
      }
      case 'previewEnd':
        if(moving===m.target)moving=undefined
        return
      case 'pick':
        if(m.frameRev===acknowledged && m.seq===seq)relay.pick(m.target)
        return
      case 'event': {
        const e=m.event
        const node=shown?.nodes.get(e.target)
        const offered=e.kind==='onDrop' && e.value===null
        check(e.seq===seq+1 && m.frameRev===acknowledged &&
          (offered || accepts(node,e.kind,e.value,shown?.nodes)))
        const placement=offered?relay.take(e.target,e.ticket):null
        seq=e.seq
        if(!offered && !partial)edits.input(node,e)
        post({type:'event',event:e,placement})
        return
      }
      case 'commit':
        if (m.seq===seq && ui.visible()) edits.commit(m)
        return
      case 'checked':
        pending.get(m.request)?.(m)
        return
      default: fail('视图显示失败，可查看源码或重置')
    }
  }
  function resize(px) {
    check(Number.isFinite(px))
    frame.style.height=Math.min(4096,Math.max(1,px))+'px'
  }
  function attach(e) {
    if (dead || e.source!==frame.contentWindow || e.origin!=='null' || e.data!==channel) return
    window.removeEventListener('message',attach)
    const pair=new MessageChannel()
    port=pair.port1
    port.onmessage=guard(data=>{if (pair.port1===port) present(data)})
    frame.contentWindow.postMessage(channel,'*',[pair.port2])
  }
  let lastTheme
  function theme() {
    if (!dead && ready) {
      const style=liveTheme(stage)
      const key=JSON.stringify(style)
      if (lastTheme===key) return
      lastTheme=key
      frame.style.colorScheme=style.dark?'dark':'light'
      port.postMessage({type:'theme',...style})
    }
  }
  async function boot() {
    // Each side starts as soon as its own asset has passed verification.
    worker=new Worker(base+'worker.mjs',{type:'module',name:'GenUI Live'})
    worker.onmessage=guard(logic)
    worker.onerror=()=>fail('无法启动本地计算环境，请检查 Worker 和 WASM 支持')
    await Promise.all([
      resource('qjs.wasm','application/wasm').then(engine=>{
        if (dead) return
        const wasm=engine.slice(0)
        worker.postMessage({type:'boot',wasm},[wasm])
        booted=true
        loading()
        // The Worker can receive the first source while it initializes.
        // Don't pay for a round trip through the busy chat event loop.
        sendSource()
      }),
      resource('renderer.js','text/javascript').then(script=>{
        if (dead) return
        renderer=script
        loading()
        mountRenderer()
      })
    ])
  }
  function mountRenderer() {
    lastTheme=undefined
    channel=crypto.randomUUID()
    frame=document.createElement('iframe')
    frame.title='交互内容'
    frame.sandbox='allow-scripts'
    frame.referrerPolicy='no-referrer'
    frame.style.cssText='display:block;width:100%;height:1px;border:0;background:transparent'
    window.addEventListener('message',attach)
    frame.srcdoc=display(renderer,channel)
    stage.append(frame)
  }
  loading()
  boot().catch(()=>fail('加载本地视图资源失败，请重置后重试'))

  return {
    theme,
    reattach() {
      if (dead || !frame) return
      moving=undefined
      relay.clear()
      edits.reset()
      ready=false
      replay=false
      clearTimeout(paintTimer)
      port?.close()
      port=undefined
      frame.remove()
      loading()
      mountRenderer()
    },
    update(next) {
      if (dead) return
      if (source?.body===next.body && source.phase===next.phase && source.settled===next.settled) return
      // UTF-8 uses at most three bytes per UTF-16 unit. Only allocate an
      // encoded copy near the byte limit, even for a long stream of updates.
      const units=next.body.length
      if (units>maxSource || (units*3>maxSource && size(next.body)>maxSource)) return fail('内容超过 512 KiB，已停止计算')
      dirty ||= source?.body!==next.body || source?.phase!==next.phase
      source=next
      if(source.settled)relay.sync()
      if (source.phase==='stopped') return fail('片段未完成，已停止计算')
      if (dirty && (!timer || next.phase==='closed')) sendSource()
    },
    confirm:()=>stable() && edits.confirm(),
    reset:()=>{relay.pick(null);edits.reset()},
    cleared:()=>edits.cleared(),
    recheck(data) {
      if (!stable()) return false
      const id=++request
      return new Promise(resolve=>{
        const timeout=setTimeout(()=>pending.get(id)?.(false),120)
        pending.set(id,m=>{
          clearTimeout(timeout)
          pending.delete(id)
          resolve(!!m && stable() && m.frameRev===acknowledged && m.seq===seq && edits.valid(data,m.eligible))
        })
        port.postMessage({type:'check',request:id})
      })
    },
    dispose() {
      release()
      frame?.remove()
    }
  }
}
