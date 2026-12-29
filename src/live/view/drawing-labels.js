import {useLayoutEffect,useRef,useState} from 'preact/hooks'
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
const contains=(a,b,pad=0)=>a.left+pad<=b.left&&a.right-pad>=b.right&&a.top+pad<=b.top&&a.bottom-pad>=b.bottom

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

// Measure the original and intended sizes in two batches. Guessing the
// ascent from the font size is especially unreliable for small CJK text.
function place(items,t,bounds,labels,marks){
  const next=new Map()
  let minY=-Infinity,maxY=Infinity
  for(const item of items){
    const {rect:r,goal:g,cell}=item
    const box={}
    for(const k of ['left','right','top','bottom'])box[k]=r[k]+(g[k]-r[k])*t
    box.width=box.right-box.left
    box.height=box.bottom-box.top
    next.set(item,box)
    if(item.ratio<1)continue
    const left=Math.max(bounds.left,cell?.left??-Infinity)+.5
    const right=Math.min(bounds.right,cell?.right??Infinity)-.5
    const limit=box.height*.45
    const dx=Math.max(left-box.left,Math.min(0,right-box.right))
    if(Math.abs(dx)>limit||box.right+dx>right+.001)return
    box.left+=dx
    box.right+=dx
    box.dx=dx
    // Keep one baseline for peers, even if only one is near an edge.
    minY=Math.max(minY,-limit,Math.max(bounds.top,cell?.top??-Infinity)+.5-box.top)
    maxY=Math.min(maxY,limit,Math.min(bounds.bottom,cell?.bottom??Infinity)-.5-box.bottom)
    for(const other of labels){
      if(other===item)continue
      const o=next.get(other)??other.rect
      if(items.has(other)){
        // Independent captions on one line need a visible word space.
        const gap=box.height*.25
        if(next.has(other) && box.left<o.right+gap && box.right>o.left-gap &&
          box.top<o.bottom && box.bottom>o.top)return
        continue
      }
      if(box.left>=o.right+.5||box.right<=o.left-.5)continue
      if(o.bottom<=r.top+.35*r.height)minY=Math.max(minY,o.bottom+1-box.top)
      else if(o.top>=r.bottom-.35*r.height)maxY=Math.min(maxY,o.top-1-box.bottom)
      else return
    }
    // Keep data points, coloured bars and keys clear. A line box also
    // includes leading above and below the visible glyphs.
    for(const {rect:o,node} of marks){
      if(box.left>=o.right||box.right<=o.left||overlaps(r,o))continue
      const spare=node.localName==='rect'?Math.min(box.height*.15,2):0
      if(o.bottom<=r.top)minY=Math.max(minY,o.bottom-box.top-spare)
      else if(o.top>=r.bottom)maxY=Math.min(maxY,o.top-box.bottom+spare)
      else return
    }
    if(minY>maxY)return
  }
  const dy=Math.max(minY,Math.min(0,maxY))
  for(const box of next.values()){
    box.top+=dy
    box.bottom+=dy
    if(box.dx||dy)box.offset=[box.dx||0,dy]
  }
  return next
}

// Fit peers together. Growing one tick at a time produces uneven type.
// A Viewport changes the screen CTM, not the user-space to SVG scale here.
function fit(labels,bounds,plates){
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
    // Text line boxes include a little leading. Keep the label in its bar
    // when only that leading spills out, not when it crosses an axis.
    for(let i=item.end-1;i>=0;i--){
      const plate=plates[i]
      if(plate.node?.localName==='rect' && contains(plate.rect,item.rect,-Math.min(2,item.rect.height*.2))){
        item.cell=plate.rect
        break
      }
    }
    if(explicit)smallest=Math.min(smallest,size)
    const key=[size,body,explicit,style.fontWeight].join()
    if(!groups.has(key))groups.set(key,{size,body,explicit,items:[]})
    groups.get(key).items.push(item)
  }
  const peers=[]
  for(const {size,body,explicit,items} of groups.values()){
    const caption=Math.max(12,body-2)
    const goal=explicit?Math.max(size,Math.min(body,size*caption/smallest)):body
    const ratio=goal/size
    if(Math.abs(1-ratio)<.001)continue
    // Fit real rows of labels, then aligned columns. An unrelated
    // caption in a tight corner should not shrink the entire drawing.
    const rows=new Map(),columns=new Map()
    for(const item of items){
      item.ratio=ratio
      const row=Math.round(item.rect.top)
      if(!rows.has(row))rows.set(row,[])
      rows.get(row).push(item)
    }
    for(const row of [...rows.values()].sort((a,b)=>a[0].rect.top-b[0].rect.top)){
      if(row.length>1){peers.push(row);continue}
      const [item]=row,{rect:r,style}=item
      const x=style.textAnchor==='middle'?(r.left+r.right)/2:style.textAnchor==='end'?r.right:r.left
      const key=style.textAnchor+Math.round(x)
      const column=columns.get(key)
      if(column && r.top-column.at(-1).rect.bottom<=3*body)column.push(item)
      else {
        const fresh=[item]
        columns.set(key,fresh)
        peers.push(fresh)
      }
    }
  }
  // A tinted background can extend underneath an axis. Treat opaque
  // coloured bars as obstacles, while keeping labels inside their cells.
  const marks=plates.filter(({node,color})=>node?.matches('circle,ellipse') ||
    node?.localName==='rect' && color && !['var(--soft)','var(--surface)'].includes(node.getAttribute('fill')))
  for(const item of labels)if(item.ratio)item.node.style.fontSize=item.font*item.ratio+'px'
  for(const item of labels)if(item.ratio)item.goal=item.node.getBoundingClientRect()
  for(const group of peers.sort((a,b)=>b.length-a.length)){
    const items=new Set(group)
    for(const t of [1,.875,.75,.625,.5,.375,.25,.125,0]){
      const next=place(items,t,bounds,labels,marks)
      if(!next)continue
      for(const item of items){
        item.rect=next.get(item)
        item.size=item.font*(1+(item.ratio-1)*t)+'px'
      }
      break
    }
  }
  separate(labels,plates,bounds)
  for(const item of labels)if(item.ratio)item.node.style.fontSize=item.size||''
}

// Two different captions written on top of each other may fit on adjacent
// lines. Keep their horizontal anchors and paint order. Only use clear
// space on the same plate, without moving either by more than one line.
function separate(labels,plates,bounds){
  for(let i=0;i<labels.length;i++){
    const a=labels[i],r=a.rect
    if(!a.font||r.offset)continue
    for(let j=i+1;j<labels.length;j++){
      const b=labels[j],s=b.rect
      if(!b.font||s.offset||a.cell!==b.cell||!overlaps(r,s))continue
      if(Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top)<.6*Math.max(r.height,s.height) ||
        Math.min(r.right,s.right)-Math.max(r.left,s.left)<.5*Math.min(r.width,s.width))continue
      if(a.node.parentElement!==b.node.parentElement||a.node.textContent===b.node.textContent||
        a.node.closest('[data-drag],[role="button"]'))continue
      const up=Math.min(r.height,r.top-bounds.top-.5,r.bottom-s.top+1)
      const down=r.bottom+1-up-s.top
      if(up<=0||down>s.height||s.bottom+down>bounds.bottom-.5)continue
      const band={left:Math.min(r.left,s.left),right:Math.max(r.right,s.right),top:r.top-up,bottom:s.bottom+down}
      if(labels.some(l=>l!==a&&l!==b&&overlaps(band,l.rect))||
        plates.some(p=>overlaps(band,p.rect)&&!(p.node?.localName==='rect'&&contains(p.rect,band))))continue
      for(const [item,dy] of [[a,-up],[b,down]]){
        const {left,right,top,bottom,width,height}=item.rect
        item.rect={left,right,top:top+dy,bottom:bottom+dy,width,height,offset:[0,dy]}
      }
      break
    }
  }
}

function restore(svg,disable=false){
  for(const node of svg.querySelectorAll('text[style]:not(defs *)')){
    node.style.fontSize=''
    node.style.translate=''
    node.style.fill=''
    node.style.stroke=''
    node.style.strokeWidth=''
    node.style.paintOrder=''
    if(disable)node.removeAttribute('data-ink')
  }
}

// Two small labels justify zoom. A lone superscript does not. This
// linear pass still works when the drawing is too dense for pairwise fit.
function focusScale(text){
  let first=Infinity,second=Infinity
  for(const node of text){
    const style=getComputedStyle(node)
    if(style.stroke!=='none'||style.opacity!=='1'||style.fill==='none'||style.fillOpacity==='0')continue
    const m=node.getCTM()
    const px=m && parseFloat(style.fontSize)*Math.hypot(m.c,m.d)
    if(px>0 && px<10 && px<second && node.getBoundingClientRect().width){
      second=Math.max(first,px)
      first=Math.min(first,px)
      if(second<11/3)return 4
    }
  }
  return Math.ceil(11/second)
}

function adjust(svg,passive){
  restore(svg)
  // Marker artwork in defs uses its own coordinates and isn't painted here.
  const text=svg.querySelectorAll('text:not(defs *)')
  if(!svg.clientWidth||!text.length||matchMedia('(forced-colors: active)').matches)return
  const nodes=svg.querySelectorAll(':is(rect,circle,ellipse,line,path,polyline,polygon,text):not(defs *)')
  // Bound shape/label and label/label comparisons together. Hundreds
  // of paths with two captions cost far less than hundreds of captions.
  if((nodes.length+text.length)*text.length>32000)return passive?focusScale(text):0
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
  fit(labels,bounds,plates)
  const scale=passive?focusScale(text):0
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
  for(const {node,rect} of labels){
    if(!rect.offset)continue
    const m=node.getScreenCTM()
    if(m?.a&&m.d)rect.shift=rect.offset[0]/m.a+'px '+rect.offset[1]/m.d+'px'
  }
  for(const {node,size,ink,paper,font,rect} of labels){
    if(rect.shift)node.style.translate=rect.shift
    node.toggleAttribute('data-ink',!!ink)
    if(ink)node.style.fill=ink
    if(paper){
      node.style.paintOrder='stroke'
      node.style.stroke=paper
      node.style.strokeWidth=.24*(size?parseFloat(size):font)+'px'
    }
  }
  return scale
}

export function useDrawingLabels(ref,enabled,interactive,preview,passive){
  const paused=useRef(false),update=useRef()
  const [factor,setFactor]=useState(0)
  const magnify=passive&&factor>0
  paused.current=preview
  useLayoutEffect(()=>{
    const svg=ref.current
    if(!enabled){restore(svg,true);return}
    if(!paused.current){
      const initial=adjust(svg,passive)
      if(passive)setFactor(initial||0)
    }
    let frame
    const schedule=()=>{
      if(!frame&&!paused.current)frame=requestAnimationFrame(()=>{
        frame=0
        if(!paused.current&&!svg.getAnimations?.({subtree:true}).length){
          const next=adjust(svg,passive)
          if(passive)setFactor(next||0)
        }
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
  },[enabled,interactive,passive,magnify])
  // Drag previews keep the last fit. Measure again once the edit settles.
  useLayoutEffect(()=>{if(!preview)update.current?.()},[preview,enabled,interactive])
  return magnify?factor:0
}
