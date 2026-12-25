(()=>{
 const emit=(kind,data={})=>parent.postMessage({kind,...data},'*')
 let collect
 const mutedRules=[]
 function gather(rules){
  for(const rule of rules){
    if(rule.style?.getPropertyValue('color').trim()==='var(--muted)')mutedRules.push(rule.style)
    if(rule.cssRules)gather(rule.cssRules)
  }
 }
 window.ui=Object.freeze({data:__provided,context(fn){collect=fn;emit("provider")}})
 for(const name of ["pointerdown","keydown","input","change","click"])addEventListener(name,e=>{if(e.isTrusted)emit("interact")},true)
 addEventListener("message",e=>{
  if(e.source!==parent||!e.data)return
  const {kind,seq,dark}=e.data
  if(kind==='legibility'){
    if(!mutedRules.length)for(const sheet of document.styleSheets)gather(sheet.cssRules)
    for(const style of mutedRules)style.color=e.data.on?'var(--faint)':'var(--muted)'
    return
  }
  if(kind==='theme'){document.body.classList.toggle('dark',dark);document.body.toggleAttribute('data-ds-dark-theme',dark);return}
  if(kind==='read'){
   try{
    const fields={}
    if(!collect){
     for(const el of document.querySelectorAll("select,input[type=radio]:checked,input[type=checkbox],input[type=range]")){
      if(!el.getClientRects().length||el.matches(":disabled")||el.closest('[hidden],[inert],[aria-hidden=true]'))continue
      const key=el.getAttribute("aria-label")||el.name||el.id
      if(!key)continue
      fields[key]=el.type==='checkbox'?el.checked:el.value
     }
    }
    const value=collect?collect():fields
    emit("snapshot",{seq,source:collect?'ui.context':'控件当前值',value:value==null?null:JSON.parse(JSON.stringify(value))})
   }catch(err){emit("snapshot",{seq,error:String(err)})}
  }
 })
 const report=e=>emit("failure",{error:String(e.message||e.reason||'渲染异常')})
 addEventListener('error',report);addEventListener('unhandledrejection',report)
 function measure(){emit("height",{h:Math.ceil(document.body.getBoundingClientRect().height),width:document.documentElement.clientWidth,ox:document.body.scrollWidth>document.body.clientWidth+1})}
 addEventListener('DOMContentLoaded',()=>{new ResizeObserver(measure).observe(document.body);measure()})
})()
