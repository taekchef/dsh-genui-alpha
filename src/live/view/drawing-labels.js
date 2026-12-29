import {useLayoutEffect,useRef} from 'preact/hooks'
import {readable,rgb} from './contrast.js'

// Only adjust opaque, unambiguous ink. The browser resolves currentColor,
// theme variables and SVG inheritance before we look at a label.
function solid(color){
  if(/^#[\da-f]{3}$/i.test(color))return rgb(color.replace(/[\da-f]/gi,c=>c+c))
  if(/^#[\da-f]{6}$/i.test(color))return rgb(color)
  if(/^rgb\([\d ,.]+\)$/.test(color))return color.match(/[\d.]+/g).map(Number)
}
function paper(svg){
  for(let el=svg.parentElement;el;el=el.parentElement){
    const bg=getComputedStyle(el).backgroundColor
    if(bg!=='rgba(0, 0, 0, 0)')return solid(bg)
  }
  const root=document.documentElement,dark=root.dataset.theme==='dark'
  return solid(root.style.getPropertyValue(dark?'--host-dark-paper':'--host-light-paper').trim()||
    (dark?'#151517':'#ffffff'))
}
const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top

// Sample the topmost painted layer under the centre and the ends of the
// label, in the shape's own coordinate system. Never guess on a split fill.
function underneath(label,plates,base){
  const {rect:box,end}=label
  let checks=0
  for(let i=end-1;i>=0;i--){
    const {node,rect,color}=plates[i]
    if(!overlaps(box,rect))continue
    if(plates[i].line){label.crossing=true;continue}
    if(++checks>8||node.getAttribute('d')?.length>4096)return
    const inverse=plates[i].inverse??=node.getScreenCTM()?.inverse()
    if(!inverse||!Number.isFinite(inverse.a)||!node.isPointInFill)return
    let hits=0
    for(const [x,y] of [[.5,.5],[.12,.25],[.88,.25],[.12,.75],[.88,.75]]){
      const point=new DOMPoint(box.left+x*box.width,box.top+y*box.height)
      if(node.isPointInFill(point.matrixTransform(inverse)))hits++
    }
    if(hits)return hits===5?color:undefined
  }
  return base
}

function scaled({rect:r,style},ratio){
  const x=style.textAnchor==='middle'?.5:style.textAnchor==='end'?1:0
  const y=['middle','central'].includes(style.dominantBaseline)?.5:
    ['hanging','text-before-edge'].includes(style.dominantBaseline)?.1:.8
  const dw=r.width*(ratio-1),dh=r.height*(ratio-1)
  return {left:r.left-x*dw,right:r.right+(1-x)*dw,top:r.top-y*dh,bottom:r.bottom+(1-y)*dh,
    width:r.width+dw,height:r.height+dh}
}

// Fit peers together. Growing one tick at a time produces uneven type.
// A Viewport changes the screen CTM, not the user-space to SVG scale here.
function fit(labels,bounds){
  const groups=new Map()
  let smallest=Infinity
  for(const item of labels){
    const {node,style}=item
    if(!item.color||style.stroke!=='none'||!item.rect.width)continue
    const m=node.getCTM()
    if(!m||m.a<=0||m.d<=0||m.b||m.c)continue
    item.font=parseFloat(style.fontSize)
    const size=item.font*m.d,explicit=!!node.closest('[font-size]')
    const body=(parseFloat(style.getPropertyValue('--host-size'))||14)*Number(style.getPropertyValue('--scale'))
    if(!Number.isFinite(size)||!size||!body)continue
    if(explicit)smallest=Math.min(smallest,size)
    // The legend, a centred heading and axis ticks may share the same
    // declared size but have very different amounts of horizontal room.
    const key=[size,body,explicit,style.textAnchor,style.fontWeight].join()
    if(!groups.has(key))groups.set(key,{size,body,explicit,items:[]})
    groups.get(key).items.push(item)
  }
  for(const {size,body,explicit,items} of groups.values()){
    const caption=Math.max(12,body-2)
    const goal=explicit?Math.max(size,Math.min(body,size*caption/smallest)):body
    // A large viewBox can make 12 drawing units only 4 screen pixels.
    // Let the available space and the host's type scale limit the fit.
    const max=goal/size
    if(Math.abs(1-max)<.001)continue
    for(const fraction of [1,.75,.5,.25]){
      const ratio=1+(max-1)*fraction
      const next=new Map(items.map(item=>[item,scaled(item,ratio)]))
      if(ratio>1&&items.some(item=>{
        const r=next.get(item)
        return r.left<bounds.left||r.right>bounds.right||r.top<bounds.top||r.bottom>bounds.bottom||
          labels.some(other=>item!==other&&overlaps(r,next.get(other)??other.rect))
      }))continue
      for(const item of items){
        item.rect=next.get(item)
        item.size=item.font*ratio+'px'
      }
      break
    }
  }
}

function restore(svg,disable=false){
  for(const node of svg.querySelectorAll('text[style]')){
    node.style.fontSize=''
    node.style.fill=''
    node.style.stroke=''
    node.style.strokeWidth=''
    node.style.paintOrder=''
    if(disable)node.removeAttribute('data-ink')
  }
}

function adjust(svg){
  restore(svg)
  if(!svg.clientWidth||!svg.querySelector('text')||matchMedia('(forced-colors: active)').matches)return
  const nodes=svg.querySelectorAll('rect,circle,line,path,polyline,polygon,text')
  if(nodes.length>320||svg.querySelectorAll('text').length>80)return
  const bounds=svg.getBoundingClientRect(),base=paper(svg),plates=[],labels=[]
  for(const node of nodes){
    const style=getComputedStyle(node)
    if(style.opacity==='0'||node.classList.contains('grip'))continue
    if(node.localName==='line'||style.fill==='none'||style.fillOpacity==='0'){
      if(style.stroke!=='none'&&style.strokeOpacity!=='0'&&node.matches('line,polyline,path'))
        plates.push({line:true,rect:node.getBoundingClientRect()})
      continue
    }
    const rect=node.getBoundingClientRect()
    const color=style.fillOpacity==='1'&&!node.closest('[opacity]:not([opacity="1"])')?solid(style.fill):null
    // Fixed labels still occupy space when their neighbours grow.
    if(node.localName==='text')labels.push({node,style,rect,color:node.hasAttribute('data-fixed')?null:color,end:plates.length})
    else plates.push({node,rect,color})
  }
  fit(labels,bounds)
  for(const item of labels){
    const {node,style,color}=item
    if(!color||style.stroke!=='none')continue
    if(node.closest('[fill^="light-dark("],[color^="light-dark("]'))continue
    const bg=underneath(item,plates,base)
    if(!bg)continue
    item.ink=readable(color,bg,true)
    // A label on a rule needs separation from the line, not a larger box.
    // Paint behind the glyphs only on a known, uniform background.
    if(item.crossing&&item.font)item.paper='rgb('+bg.join(' ')+')'
  }
  for(const {node,size,ink,paper,font} of labels){
    if(size)node.style.fontSize=size
    node.toggleAttribute('data-ink',!!ink)
    if(ink)node.style.fill=ink
    if(paper){
      node.style.paintOrder='stroke'
      node.style.stroke=paper
      node.style.strokeWidth=.24*(size?parseFloat(size):font)+'px'
    }
  }
}

export function useDrawingLabels(ref,enabled,interactive,preview){
  const paused=useRef(false),update=useRef()
  paused.current=preview
  useLayoutEffect(()=>{
    const svg=ref.current
    if(!enabled){restore(svg,true);return}
    let frame
    const schedule=()=>{
      if(!frame&&!paused.current)frame=requestAnimationFrame(()=>{
        frame=0
        if(!paused.current&&!svg.getAnimations?.({subtree:true}).length)adjust(svg)
      })
    }
    update.current=schedule
    const observer=new ResizeObserver(schedule)
    observer.observe(svg)
    // Unrelated controls can update every frame. Watch the actual drawing
    // and its colour scopes, ignoring our own text overrides and camera.
    const changes=new MutationObserver(entries=>{
      if(entries.some(e=>e.target.localName!=='text'||!['style','data-ink'].includes(e.attributeName)))schedule()
    })
    changes.observe(svg,{subtree:true,childList:true,attributes:true,characterData:true})
    for(let el=svg.parentElement;el;el=el.parentElement){
      if(el.matches('.theme,.surface,.flow,.stack,:root'))
        changes.observe(el,{attributeFilter:['style','class','data-theme']})
    }
    svg.addEventListener('transitionend',schedule)
    svg.addEventListener('transitioncancel',schedule)
    return ()=>{
      update.current=null
      cancelAnimationFrame(frame)
      observer.disconnect()
      changes.disconnect()
      svg.removeEventListener('transitionend',schedule)
      svg.removeEventListener('transitioncancel',schedule)
    }
  },[enabled,interactive])
  // Drag previews keep the last fit. Measure again once the edit settles.
  useLayoutEffect(()=>{if(!preview)update.current?.()},[preview,enabled,interactive])
}
