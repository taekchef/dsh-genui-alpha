// Fixed Preact adapter for the purchase fixture. No raw guest props/HTML reach DOM.
import {h,render} from 'preact'
export function mount(root,send){
 let draft=null,local=0,original=null,seen=0
 const sliderInput=e=>{
  draft=e.currentTarget.valueAsNumber
  send({type:'action',target:'slider',value:draft,seq:++local})
 }
 function node(n,k){
  if(typeof n==='string'||typeof n==='number')return n
  const kids=n.k.map(node),key=n.tag+k
  switch(n.tag){
   case 'Slider':return h('label',{key},n.p.label,
     h('input',{type:'range',min:0,max:20,step:1,value:draft??n.p.value,onInput:sliderInput}),
     h('output',null,(draft??n.p.value)+'%'))
   case 'Table':return h('table',{key},
    h('thead',null,h('tr',null,n.p.columns.map(c=>h('th',{key:c},c)))),
    h('tbody',null,n.p.data.map(r=>h('tr',{key:r.每包},n.p.columns.map((c,j)=>
     h('td',{key:c},j?r[c]:h('button',{onClick:()=>send({type:'action',target:'row',value:r.每包,seq:++local})},r[c])))))))
   case 'Value':return h('b',{key},kids,n.p.unit)
   case 'Row':return h('section',{key},kids)
   case 'Text':return h('span',{key},kids)
   case 'Theme':return h('div',{key},kids)
   case 'paragraph':return h('p',{key},kids)
   case 'strong':return h('strong',{key},kids)
   default:throw Error('unknown fixture node')
  }
 }
 return m=>{
   if(m.rev<=seen)return
   seen=m.rev
   if(m.through>=local)draft=null
   render(h('article',null,m.tree.map(node)),root)
   const slider=root.querySelector('input')
   if(!original){original=slider;slider.focus()}
   send({type:'painted',rev:m.rev,through:m.through,source:m.source,
    model:m.tree[0].p.value,value:slider.valueAsNumber,same:slider===original,
    focus:root.getRootNode().activeElement===slider,
    need:root.querySelector('strong')?.textContent,
    order:root.querySelector('section')?.textContent,
    cells:[...root.querySelectorAll('tbody tr:nth-child(2) td')].map(t=>t.textContent)})
 }
}
