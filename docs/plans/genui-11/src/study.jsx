import Resources from './resources.jsx'
import Decisions from './decisions.jsx'
import {render,Fragment} from 'preact'
import {useState,useRef,useLayoutEffect,useEffect} from 'preact/hooks'
import {directory,posts,specs} from '../tmp/articles.jsx'
import tokens from '../tokens.v1.json'
import guide from '../guide.json'
import coverage from '../coverage.json'
const catalog=new Map(directory.map(d=>[d.name,d]))
const marks={
 file:'M5 3h9l5 5v13H5zM14 3v6h5m-10 4h6m-6 4h6',
 calendar:'M3 6h18v15H3zM7 3v6M17 3v6M3 11h18M7 15h2m4 0h4m-10 3h4',
 gantt:'M3 3v18h18M6 6h6v2H6zm4 5h7v2h-7zm4 5h7v2h-7z',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l4 2',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6',
 area:'M3 4v16h18M6 15l4-6 5 3 5-7v12H6z',
 scatter:'M3 4v16h18M7 14h.2m2.8-4h.2m1 5h.2m2-7h.2m1 4h.2m3-6h.2m1 4h.2',
 map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
 sun:'M12 2v2M4.8 4.8l1.4 1.4M2 12h2M20 12h2m-4.2-5.8 1.4-1.4M6 16a7 7 0 1 1 12 0M3 16h18M6 20h12',
 cup:'M3 8h14v5q0 6-7 6t-7-6ZM17 9h1q4 0 3 3t-4 3M6 3v2m4-2v2m4-2v2M3 21h15',
 trend:'M3 4v16h18M6 15l4-5 4 2 6-7M16 5h4v4',
 bar:'M4 20h16M6 16v-5m6 5V4m6 12V8',
 type:'M3 7V4h12v3M9 4v16m-3 0h6M21 20v-6a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
 layout:'M4 3h16q1 0 1 1v16q0 1-1 1H4q-1 0-1-1V4q0-1 1-1M10 3v18M10 11h11',
 check:'M20 12v7q0 1-1 1H5q-1 0-1-1V5q0-1 1-1h10M9 11l3 3 9-10',
 edit:'M12 4H5Q3 4 3 6V19Q3 21 5 21H18Q20 21 20 19V13M9 15l1-4 9-9 3 3-9 9Z',
 chart:'M3 5v15h18M6 16l5-6 4 3 5-8M6 7h2m5-2h2m3 11h2',
 shape:'M4 11 9 3l5 8ZM3 15h6v6H3zm18 2a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 inventory:'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
 rules:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 moon:'M21 14.5A9.2 9.2 0 0 1 9.5 3a9.2 9.2 0 1 0 11.5 11.5Z',reset:'M4 4v5h5M4 9a8.5 8.5 0 1 1 .5 7',
 mobile:'M7 2h10q1 0 1 1v18q0 1-1 1H7q-1 0-1-1V3q0-1 1-1M11 18.5h2',wide:'M3 4h18v13H3zM8 21h8M12 17v4',
 code:'m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',close:'m6 6 12 12M18 6 6 18',right:'m9 6 6 6-6 6',
 menu:'M3 6h18M3 12h18M3 18h18',arrow:'M4 12h16m-6-6 6 6-6 6',copy:'M9 9h12v12H9zM5 15H3V3h12v2',
 info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 10v6m0-9v.1'
}
const I=({k,n=17})=><svg viewBox="0 0 24 24" width={n} height={n} aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d={marks[k]}/></svg>
const brand=<svg viewBox="0 0 32 32" width="29" height="29" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#1853a0"/><path d="m7 12 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5" fill="none" stroke="white" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>
const more=[{id:'all',title:'组件目录',icon:'inventory'},{id:'rules',title:'视觉规范',icon:'rules'},{id:'coverage',title:'能力边界',icon:'info'},{id:'decision',title:'组件取舍',icon:'rules'},{id:'resources',title:'资源与授权',icon:'file'}]
const pages=specs.concat(more)
const groups=[['手册导读',23,25],['时间与选择',0,6],['图表与视野',6,10],['设计系统',20,23],['完整回答',10,14],['组件组合',14,20]]
const extension={Field:'日期、时间与多行',DotMark:'数值散点与重合点',Plot:'自定数值域'}
const kindOf=c=>c.family==='behavior'?'0.8 提案 · 通用行为':c.candidate?(c.family==='plot'?'候选 · 图表图层':'候选 · 独立控件'):extension[c.name]?'0.7 扩展 · '+extension[c.name]:'0.7 已有设计'
const aliases={Select:'RadioGroup 单选组 分段 下拉 搜索 多选',Field:'多行 日期 时间 文本框',DotMark:'散点 重合',BarMark:'堆叠柱状',IntervalMark:'课程表 甘特图 排期',AreaMark:'面积 范围 区间带',RangeSlider:'上下限 价格区间',Viewport:'平移 缩放 双指'}
const T=({title,k,fn,selected,txt})=><button aria-label={title} title={title} aria-pressed={selected} class="tool" onClick={fn}><I k={k}/>{txt&&<span>{txt}</span>}</button>
function Nav({page,go}){
 return <aside class="nav">
  <div class="brand">{brand}GenUI <small>0.11</small></div>
  {groups.map(([name,start,end])=><div class="navgroup" key={start}><h3>{name}</h3>
   {pages.slice(start,end).map(it=><button key={it.id} data-page={it.id} class="navitem" aria-current={page.id===it.id?'page':undefined} onClick={()=>go(it.id)}><I k={it.icon} n={18}/>{it.title}{it.id==='all'&&<span>{catalog.size}</span>}</button>)}
  </div>)}
  <div class="foot">组件与视觉设计研究</div>
 </aside>
}
function Details({name}){
 const c=catalog.get(name),g=guide[name]
 return <section class="detail">
  <div class="name"><code>{name}</code><b>{g.cn}</b></div>
  <div class="kind">{kindOf(c)}</div>
  <h4>默认呈现</h4><p>{g.look}</p>
  <h4>状态与边界</h4><p>{g.state}</p>
  <h4>交给模型</h4><p>{g.author}</p>
  {!!Object.keys(c.props).length&&<details><summary>属性清单</summary>
   {Object.entries(c.props).map(([k,v])=><div class="prop" key={k}><code>{k}</code><span>{v.endsWith('!')?'必填 · ':''}{v.replace(/!$/,'')}</span></div>)}
  </details>}
 </section>
}
function Inspector({s,name,pick,go}){
 const tags=s.tags.slice().sort((a,b)=>{const order=['general','plot','scene','behavior'];return order.indexOf(catalog.get(a).family)-order.indexOf(catalog.get(b).family)})
 return <aside class="inspect-panel">
  <h2>这份{s.q?'回答':'样例'}的组成 <span>{s.tags.length}</span></h2>
  <p>{s.note}</p>
  <div class="pills">{tags.map(t=><button key={t} onClick={()=>pick(t)} aria-pressed={name===t} title={guide[t].cn}>{catalog.get(t).candidate&&<i/>}{t}</button>)}</div>
  {tags.some(t=>catalog.get(t).candidate)&&<div class="key"><i/> 增补候选，未写入正式目录</div>}
  {s.id==='venue'&&<button class="link" onClick={()=>go('resources')}>试播短片与核对附件 →</button>}
  <Details key={name} name={name}/>
  {specs.some(t=>t.id!==s.id&&t.tags.includes(name))&&<><h3 class="why">也用到了 {name}</h3><div class="case-links">{specs.filter(t=>t.id!==s.id&&t.tags.includes(name)).slice(0,3).map(t=><button key={t.id} onClick={()=>go(t.id,name)}>{t.title} →</button>)}</div></>}
  <div class="case-links"><button class="link" onClick={()=>go('decision')}>为什么这样划分？</button></div>
  <button class="link" onClick={()=>go('all')}>查看全部组件 <I k="arrow" n={15}/></button>
 </aside>
}
function Index({go}){
 const [filter,set]=useState('全部'),[q,query]=useState('')
 const matches=directory.filter(t=>(filter==='全部'||(filter==='增补候选'?t.candidate:t.family===({'通用组件':'general','图表图层':'plot','图元':'scene','通用行为':'behavior'})[filter]))&&[t.name,guide[t.name].cn,guide[t.name].author,aliases[t.name]].join(' ').toLowerCase().includes(q.toLowerCase().trim()))
 return <article class="doc">
  <h1>组件目录</h1>
  <p>保留 0.7 的 22 个通用组件、3 个图表图层和 8 个图元。另列 5 个控件、3 个图层和 1 个视野行为提案。点击名称，在实际组合中查看规范与用法。</p>
  <div class="filters">{['全部','通用组件','图表图层','图元','通用行为','增补候选'].map(t=><button key={t} aria-pressed={t===filter} onClick={()=>set(t)}>{t}</button>)}<input type="search" value={q} onInput={e=>query(e.currentTarget.value)} placeholder="查找名称或用途" aria-label="查找组件"/></div>
  {!matches.length&&<p>没有匹配项。<button class="link" onClick={()=>{query('');set('全部')}}>显示全部</button></p>}
  {matches.map(t=>{
   const n=t.name,g=guide[n],ex=specs.find(s=>s.initial===n)||specs.find(s=>s.tags.includes(n))
   return <button key={n} class="entry" onClick={()=>go(ex.id,n)}><div><b>{g.cn}</b>{t.candidate?<em>候选</em>:extension[n]?<em>扩展</em>:null}<code>{n}</code></div><span>{g.look}</span><I k="right" n={15}/></button>
  })}
 </article>
}
function Coverage({go}){
 const [category,choose]=useState('增补候选')
 const cats=[...new Set(coverage.map(t=>t.category))]
 return <article class="doc">
  <h1>能力边界</h1>
  <p>从旧题和常见操作中整理了 36 个判断场景。每组说明一个问题交给谁解决。它们覆盖的粒度不同，不能据此计算产品完成率。</p>
  <div class="filters">{cats.map(t=><button key={t} aria-pressed={category===t} onClick={()=>choose(t)}>{t} · {coverage.filter(r=>r.category===t).length}</button>)}</div>
  {coverage.filter(r=>r.category===category).map(t=><section class="decision" key={t.task}>
   <div><strong>{t.task}</strong><span>{t.owner}</span></div>
   <div><p>{t.reason}</p>{t.example&&<button class="link" onClick={()=>go(t.example, catalog.has(t.owner)?t.owner:undefined)}>看「{specs.find(s=>s.id===t.example).title}」<I k="arrow" n={14}/></button>}</div>
  </section>)}
 </article>
}
function Rules({palette:p}){
 const [pair,change]=useState(0)
 const pairs=[['插图','图注',4,4],['插图','正文',4,8],['正文','标题',8,20],['标题','正文',6,8],['分组','正文',12,8]]
 const [up,down,a,b]=pairs[pair]
 return <article class="doc rules">
  <h1>视觉规范</h1>
  <p>延续对话正文。让标题、数字、图表和操作有各自清楚的层级。下列色值直接来自 0.7 的主题参数，明暗切换时一起更新。</p>
  <h2>文字和数字</h2>
  <div class="glyphs">{[[32,'读数','1,248.50'],[22,'二级标题','一周结余'],[18,'三级标题','收入与支出'],[16,'正文','周三收支相抵，周四没有记账。'],[13,'图注','按有记录的六天计算']].map(([size,title,txt])=><div key={size}><span>{title} · {size}</span><b style={{fontSize:size,fontWeight:size>16?650:400}}>{txt}</b></div>)}</div>
  <h2>语义色</h2>
  <div class="colors">{[['正文',p.body],['次要文字',p.muted],['强调',p.accent.blue],['错误',p.danger],['焦点',p.focus],['选中底',p.selected],['控件边界',p.outline],['分隔线',p.rule]].map(([k,v])=><div key={k}><i style={{background:v}}/><span>{k}<code>{v}</code></span></div>)}</div>
  <h2>图表系列</h2><div class="colors">{p.series.map((c,i)=><div key={i}><i style={{background:c}}/><code>{c}</code></div>)}</div>
  <p>同一系列保留同一身份，换图形、加标记或直接标注。不要用颜色独自区分系列、错误和选择。</p>
  <h2>元素之间隔多远</h2>
  <div class="filters">{pairs.map(([x,y],i)=><button key={i} aria-pressed={pair===i} onClick={()=>change(i)}>{x}与{y}</button>)}</div>
  <div class="gapDemo"><div>{up} · 后距 {a}</div><i style={{height:Math.max(a,b)}}/><div>{down} · 前距 {b}</div></div>
  <p>实际间距 <b>{Math.max(a,b)} px</b>，取前后偏好的较大值。明确给出 gap 时直接采用，0 也有效。</p>
  <h2>边界与操作</h2>
  {['间距 4 / 8 / 12 / 20 px，容器圆角 2 / 4 / 8 / 12 px。独立控件和插图可以有自己的轮廓。','正文按实际可用宽度断行。控件最小目标 24 × 24，常用触屏目标优先 44 × 44。','正常文字至少 4.5∶1，必要的图形和边界至少 3∶1。装饰线不承担控件识别。','键盘焦点另画 3 px 外环，偏移 2 px。错误、选中和焦点可同时存在。','查值立即生效，色彩过渡 120 ms，进入动画上限 160 ms。减少动效时停用过渡。','当前为固定样例离线研究。组件名称、候选和视觉规范均不代表产品实现进度。'].map(t=><p class="ruleline" key={t}>{t}</p>)}
 </article>
}
function Source({s}){
 const [result,change]=useState('复制原文'),raw=s.raw,ref=useRef()
 async function copy(){
  try{await navigator.clipboard.writeText(raw);change('已复制')}
  catch{const range=document.createRange(),sel=window.getSelection();range.selectNodeContents(ref.current);sel.removeAllRanges();sel.addRange(range);change(document.execCommand('copy')?'已复制':'已选中')}
 }
 return <article class="source">
  <h2>{s.title} · 原文</h2><p>Markdown 与 dsh-live v1。仅供离线研究，不在这里运行外部代码。</p>
  {s.tags.some(n=>catalog.get(n).candidate)&&<p class="candidate">用到了拟议接口 {s.tags.filter(n=>catalog.get(n).candidate).join('、')}。</p>}
  {['date','notes','scatter'].includes(s.id)&&<p class="candidate">本例演示了 {s.initial} 的扩展用法，{extension[s.initial]}。</p>}
  <button class="link" onClick={copy}><I k="copy"/>{result}</button>
  <pre ref={ref}>{raw}</pre>
 </article>
}
function Panel({children,close,title}){
 const ref=useRef()
 useLayoutEffect(()=>{const el=ref.current;el.showModal();return()=>el.close()},[])
 return <dialog ref={ref} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}} aria-label={title}>
  <div><header>{title}<T title="关闭" k="close" fn={close}/></header>{children}</div>
 </dialog>
}
function colors(dark){
 const p=tokens[dark?'dark':'light'],o=tokens[dark?'light':'dark']
 return {'--paper':p.surface,'--soft':p.subtle,'--fg':p.body,'--muted':p.muted,'--blue':p.accent.blue,'--on':p.onAccent,'--danger':p.danger,'--selected':p.selected,'--teal':p.accent.teal,'--s3':p.series[3],'--amber':p.accent.amber,'--s0':p.series[0],'--s1':p.series[2],'--focus':p.focus,'--rule':p.rule,'--outline':p.outline,'--opposite':o.surface,'--optext':o.body,'--opsub':o.muted,'--tip0':o.series[0],'--tip1':o.series[2]}
}
function App(){
 const initial=pages.find(p=>p.id===location.hash.slice(1))||pages.find(t=>t.id==='decision')
 const [id,show]=useState(initial.id),[name,pick]=useState(initial.initial),[dark,night]=useState(false),[thin,slim]=useState(false),[panel,setPanel]=useState(''),[ver,reset]=useState(0)
 const index=pages.findIndex(s=>s.id===id),page=pages[index],Post=posts[index]
 const go=(id,n)=>{
  const newPage=pages.find(s=>s.id===id)
  show(id);pick(n||newPage.initial);setPanel(n&&innerWidth<=1120?'spec':'')
  window.scrollTo(0,0)
 }
 const nav=<Nav {...{page,go}}/>,inspect=Post&&<Inspector {...{s:page,name,pick,go}}/>
 return <div class={'app'+(dark?' dark':'')} style={colors(dark)}>
  {nav}
  <main>
   <header class="top">
    <div class="crumb"><button class="menu" aria-label="打开目录" onClick={()=>setPanel('menu')}><I k="menu" n={21}/></button>
     <span>{groups.find(([,from,to])=>index>=from&&index<to)?.[0]}</span><I k="right" n={14}/><b>{page.title}</b>
    </div>
    <div class="actions">
     {Post&&<div class="width"><T title="自适应" k="wide" txt="自适应" selected={!thin} fn={()=>slim(false)}/><T title="320 宽" k="mobile" txt="320" selected={thin} fn={()=>slim(true)}/></div>}
     <T k={dark?'sun':'moon'} title={dark?'切换浅色':'切换深色'} fn={()=>night(!dark)}/>
     {Post&&<>
      <T title="重置样例" k="reset" fn={()=>reset(ver+1)}/>
      <button class="specButton" onClick={()=>setPanel('spec')}><I k="info"/>规范</button>
      <button class="codeBtn" onClick={()=>setPanel('source')}><I k="code"/>原文</button>
     </>}
    </div>
   </header>
   {Post?<div class="work">
     <div class="sheet"><article class={'sample'+(thin?' thin':'')}>
      {page.q&&<div class="bubble">{page.q}</div>}
      <div class="answer flow"><Post key={id+ver}/></div>
     </article></div>
     <div class="side" key={id}>{inspect}</div>
   </div>:id==='all'?<Index go={go}/>:id==='coverage'?<Coverage go={go}/>:id==='decision'?<Decisions go={go}/>:id==='resources'?<Resources go={go}/>:<Rules palette={tokens[dark?'dark':'light']}/>}
  </main>
  {panel&&<Panel key={panel} close={()=>setPanel('')} title={{spec:'组件规范',menu:'组件手册',source:'回答原文'}[panel]}>
   {panel==='menu'?nav:panel==='spec'?inspect:<Source s={page}/>}
  </Panel>}
 </div>
}
render(<App/>,document.getElementById('study'))
