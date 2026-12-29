const assert=require('node:assert/strict')
const t=require('./tokens.v1.json')
const out=[]
function l(hex){
 const [r,g,b]=hex.slice(1).match(/../g).map(h=>parseInt(h,16)/255).map(c=>c<.04045?c/12.92:((c+.055)/1.055)**2.4)
 return .2126*r+.7152*g+.0722*b
}
for(const mode of ['light','dark']){
 const p=t[mode]
 const check=(role,fg,bg,limit)=>{
  let [x,y]=[l(fg),l(bg)].sort((a,b)=>b-a)
  const value=(x+.05)/(y+.05)
  out.push({mode,role,fg,bg,value,limit})
  assert(value>=limit,JSON.stringify(out.at(-1)))
 }
 for(const bg of [p.surface,p.subtle,p.selected]){
  for(const name of ['body','muted','danger'])check(name,p[name],bg,4.5)
  for(const [name,v] of Object.entries(p.accent))check(name,v,bg,4.5)
  for(const name of ['outline','focus'])check(name,p[name],bg,3)
  p.series.forEach((c,i)=>check('series'+i,c,bg,3))
 }
 check('onAccent',p.onAccent,p.accent.blue,4.5)
 for(const bg of [p.accent.teal,p.accent.amber,p.series[2],p.series[3]])check('selected mark',p.onAccent,bg,4.5)
 check('muted buttons',p.muted,p.rule,4.5)
}
console.log(out.length+' color combinations passed')
for(const limit of [4.5,3]){
 const m=out.filter(c=>c.limit===limit).sort((a,b)=>a.value-b.value)[0]
 console.log(limit,m.role,m.fg,m.bg,m.value.toFixed(3))
}
