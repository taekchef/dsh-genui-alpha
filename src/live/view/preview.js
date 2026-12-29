// Immediate SVG motion stays local. For arbitrary formulas, send at most
// one point per animation frame, with one calculation outstanding. Retain
// only the newest sample while the worker is busy.
export function previews(send,render) {
  let base, active, queued, flight, tick, settling=false, serial=0
  function finish(restore) {
    if(!active)return
    const {target,drawn}=active
    active=queued=null
    send({type:'previewEnd',target})
    if(restore && drawn){
      const previous=base
      queueMicrotask(()=>{
        // Refit any labels recreated by the temporary drawing. A cancel is
        // neither another active preview nor a new committed animation.
        if(!active && base===previous)render({...previous,restored:true,invalidated:[]})
      })
    }
  }
  function flush(){
    tick=null
    if(queued==null || flight)return
    flight={gesture:active,request:++serial}
    send({type:'preview',target:active.target,request:flight.request,frameRev:base.frameRev,value:queued})
    queued=null
  }
  function schedule(){
    if(!flight && tick==null && queued!=null)tick=requestAnimationFrame(flush)
  }
  return {
    update(target,value) {
      if(settling || !base || active && active.target!==target)return
      if(value==null)return finish(true)
      active??={target}
      active.latest=queued=value
      schedule()
    },
    accept(event) {
      if(settling)return false
      if(!active)return true
      if(event.target!==active.target || event.kind!=='onCommit')return false
      // A derived subtree may expose different controls than the real frame.
      // Do not dispatch its callbacks while the commit is being acknowledged.
      settling=!!active.drawn
      finish(false)
      return true
    },
    get active(){return !!active||settling},
    show(frame) {
      settling=false
      base=frame
      if(active && frame.invalidated.includes(active.target))finish(false)
      render(frame)
      if(active){
        queued=active.latest
        schedule()
      }
    },
    result(m) {
      if(!flight || m.request!==flight.request)return
      const current=flight.gesture===active && m.frameRev===base.frameRev
      flight=null
      if(current && m.tree){
        active.drawn=true
        render({...base,tree:m.tree,preview:true})
      }
      schedule()
    }
  }
}
