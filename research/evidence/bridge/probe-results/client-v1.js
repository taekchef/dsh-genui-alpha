window.__ModuleLoader__.load({id:'@lab/genui-capture',factory:()=>({
 inject:['connection','sessions','conversation'],
 apply(ctx){
   // Private test instrumentation. Only the GenUI slider in the fixture is sampled.
   const lab=window.__uixLab={events:[],delay:0,drop:false}
   const note=(kind,props={})=>lab.events.push({at:Date.now(),kind,...props})
   const watched=new Map()
   const view=()=>ctx.sessions.list.getSnapshot().ids.find(id=>(ctx.sessions.retainInfo(id).getSnapshot().retainedBy.mainView??0)>0)
   function attach(sessionId){
     const binding=ctx.sessions.binding(sessionId)
     if(!binding||watched.get(sessionId)?.binding===binding)return watched.get(sessionId)
     const session=binding.session,input=ctx.conversation.input.for(binding.ctx).state
     const log=(kind,props)=>note(kind,{sessionId,...props})
     const state={binding,v:null,revision:0,used:0}
     const seen=new Set(session.getSnapshot().pendingSubmissions.map(s=>s.requestId))
     let phase=input.getSnapshot().phase,snapshot
     const stopInput=input.subscribe(()=>{
       const s=input.getSnapshot()
       if(s.phase===phase)return
       const prev=phase;phase=s.phase
       log('phase',{phase,prev})
       if(phase==='sending'){
         snapshot={revision:state.revision,v:state.revision>state.used?state.v:null,frozen:Date.now(),delay:lab.delay,drop:lab.drop}
         log('freeze',{v:snapshot.v,frozen:snapshot.frozen})
       }
       if(prev==='sending'&&phase!=='sending'&&session.getSnapshot().promptError)snapshot=undefined
       observe()
     })
     function observe(){
       for(const p of session.getSnapshot().pendingSubmissions){
         if(seen.has(p.requestId))continue
         seen.add(p.requestId)
         const id=p.requestId
         if(!snapshot){log('no-freeze',{id});continue}
         const packet=snapshot;snapshot=undefined
         state.used=packet.revision
         log('bind',{id,v:packet.v,placement:p.placement})
         const run=async()=>{
          if(packet.drop){log('dropped',{id});return}
          try{
           if(packet.delay)await new Promise(r=>setTimeout(r,packet.delay))
           const response=await fetch('api/uix/push',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({sessionId,id,v:packet.v,frozen:packet.frozen,delivery:Date.now()})})
           const result=response.ok?await response.json():{error:response.status}
           log('done',{id,result})
          }catch(err){log('error',{error:String(err)})}
         }
         void run()
       }
     }
     const stopSession=session.subscribe(observe)
     state.stop=()=>{stopSession();stopInput()}
     watched.set(sessionId,state);log('watch',{})
     return state
   }
   function sync(){
     try{
       for(const [sid,st] of watched)if(ctx.sessions.binding(sid)!==st.binding){st.stop();watched.delete(sid)}
       const id=view()
       if(id)attach(id)
     }catch(err){note('sync-failed',{error:String(err)})}
   }
   function onInput(e){
     if(!e.target.matches?.('input[type=range]')||!e.target.closest('.genui-dom-fence,[data-genui]'))return
     const sid=view(),st=sid&&attach(sid)
     if(!st)return
     st.v=Number(e.target.value);st.revision++;note('change',{sid,v:st.v,rev:st.revision})
   }
   const unsubscribe=ctx.sessions.list.subscribe(sync)
   const timer=setInterval(sync,250)
   document.addEventListener('input',onInput,true)
   sync()
   return ()=>{clearInterval(timer);document.removeEventListener('input',onInput,true);unsubscribe();for(const st of watched.values())st.stop()}
 }
})})

