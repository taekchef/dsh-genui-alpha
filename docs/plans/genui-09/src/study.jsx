import { h, Fragment, render } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { posts, specs, directory } from '../tmp/articles.jsx'
import {System} from './kit.jsx'
const icons={
 trend:'M3 4v16h18M6 15l4-5 4 2 6-7M16 5h4v4',
 sun:'M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
 cup:'M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 10h2a3 3 0 0 1 0 6h-2M6 3v2.6M10 3v2.6M14 3v2.6',
 bag:'M5 9q0-5 7-5t7 5v10q0 2-2 2H7q-2 0-2-2ZM10 4V2h4v2M5 14H3v4h2M19 14h2v4h-2M9 9h6M8 21v-6q0-2 2-2h4q2 0 2 2v6M12 13v2',
 message:'M3 11.5a9 9 0 1 1 5 8L3 21l1.3-4.8Q3 14 3 11.5ZM8 10h8M8 14h5',
 compare:'M4 4h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V5q0-1 1-1M9 4v16M15 4v16',
 mobile:'M7 2h10q1 0 1 1v18q0 1-1 1H7q-1 0-1-1V3q0-1 1-1M11 18.5h2',
 code:'m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
 moon:'M20.5 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z',
 reset:'M4 4v5h5M4 9a8.5 8.5 0 1 1 .5 7',
 close:'m6 6 12 12M18 6 6 18',
 info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5M12 7.5V8',
 more:'m6 9 6 6 6-6',
 arrow:'M5 12h14M13 6l6 6-6 6',
 copy:'M10 8h9q1 0 1 1v11q0 1-1 1h-9q-1 0-1-1V9q0-1 1-1ZM5 16H4V4q0-1 1-1h9v2',
 page:'M5 3h14v18H5ZM9 8h6M9 12h6M9 16h3',
 check:'m4 12 5 5L20 6'
}
const I=({n,size=18})=><svg width={size} height={size} viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={icons[n]}/></svg>
const Mark=()=><svg width="27" height="27" viewBox="0 0 28 28" fill="none" aria-hidden="true"><rect x="1" y="1" width="26" height="26" rx="8" fill="#146757"/><path d="m6 11 8-4 8 4-8 4-8-4Zm0 4 8 4 8-4" stroke="white" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/></svg>
const themes=[
 ['随文','把控件放在正文里','正文的对齐和字重延续到组件。用最少的边界，保留原生阅读节奏。'],
 ['图册','让图形承担解释','用衬线标题、纸色和图注组织阅读。数字、图形与表格像同一本手册。'],
 ['精读','把可操作的值放在一起','用清晰的分区、对齐的数字和直接反馈，方便连续读数或反复调整。']
]
const labels=['A','B','C']
const Tag=({i})=><><span class={'tag t'+i}>{labels[i]}</span>{themes[i][0]}</>
function Tool({icon,txt,active,click,withText=false}){
 return <button class={'tool'+(withText?' labelled':'')} aria-label={txt} title={txt} aria-pressed={active} onClick={click}><I n={icon}/>{withText&&<span>{txt}</span>}</button>
}
const usage = {
 Heading:"标题与上下文间距",Text:"文字层级和颜色",Value:"数值精度、单位和对齐",Image:"图片尺寸和替代说明",Icon:"图标尺寸与语义",Meter:"连续数值及范围",
 Stack:"纵向排列",Grid:"依据宽度自动换列",Row:"并排、基线与换行",Split:"双区比例和折叠",Box:"内边距与局部容器",Surface:"成组背景与前景色",Theme:"一组内容共用主题",Fragment:"多项展开",
 Slider:"滑动、触控和键盘调值",Press:"点按、焦点和选中反馈",Field:"编辑、输入法与校验",Switch:"开关状态和键盘操作",
 Table:"列头、数值对齐和排序",LineChart:"折线、坐标、缺测和查值",Plot:"数据尺度和图层组合",Scene:"自绘坐标与等比适配",
 LineMark:"折线层",DotMark:"标记层",RuleY:"水平参考线",Group:"分组与变换",Rect:"矩形",Line:"线段",Polyline:"折线",Path:"曲线与路径",Circle:"圆",Dot:"点",Label:"标签与锚点"
}
function Coverage({s}){
 return <div class="coverage">{[['general','通用组件'],['plot','图表图层'],['scene','图形原语']].map(([group,caption])=>{
   const names=directory.filter(t=>t.family===group&&(!s||s.tags.includes(t.name)))
   if(!names.length)return null
   return <section key={group}><h4>{caption} · {names.length}</h4>{names.map(({name})=>{
    const cases=specs.filter(c=>c.tags.includes(name))
    return <div class="cap" key={name}><b>{name}</b><span>{usage[name]}</span>{!s&&<small>{cases.length?cases.map(t=>t.title).join('、'):'留在目录中'}</small>}</div>
   })}</section>
 })}</div>
}
function Notes(){
 return <>
  <h2>组件继续由系统提供</h2>
  <p>0.7 里 22 个通用组件、3 个图表图层和 8 个图元都保留。五份回答合计用到其中 21 项。组件负责可靠的行为和默认表现，模型决定如何组织信息、做计算和建立关联。</p>
  <details class="caps"><summary>查看 0.7 完整目录及使用情况</summary><p>每项列出系统职责和调用它的回答。标有「留在目录中」的项目在本轮没有用到。这里展示的是方案覆盖范围，产品实现进度需另看。</p><Coverage/></details>
  <h3>以前没见过的需求怎么做</h3>
  <p>一张折线图用 LineChart 就能读数。若要强调超过某个阈值的点，0.7 还提供 Plot 和图层复用坐标与查值。树影这种独有几何才需要 Scene，图下的调节、数值与单位仍然复用现成组件。</p>
  <p>手冲题暴露了一个欠缺。四个 Press 共享选中值，能完成点选。建议后续补单选组，由系统再接管互斥、焦点、方向键和读屏。它还没列入 0.7。</p>
  <h2>怎样判断这三版</h2>
  <p>先读完整回答，再看控制项有没有帮你做决定。换方案时内容和操作值保留，宿主正文也不换样式。</p>
  {themes.map(([name,title,detail],i)=><section class="note" key={i}><h3><Tag i={i}/>　{title}</h3><p>{detail}</p></section>)}
  <h3>从 Intelligent UI 借鉴了什么</h3>
  <p>双城天气直接比较同一天。手表回答把测量位置交给图，常用尺寸交给表。日落的日期控件出现在解释变化幅度的段落里。我们沿用这种分工，每一处图和操作都要回答一个具体问题。</p>
  <p><a target="_blank" rel="noopener" href="https://openai.com/index/how-we-built-intelligent-ui/">OpenAI 工程文章 ↗</a>　<a target="_blank" rel="noopener" href="https://openai.com/index/gpt-6-for-everyone/">产品公开示例 ↗</a></p>
  <h3>哪些属于设计系统</h3>
  <p>组件处理刻度、排版、输入、焦点和查值。每题原文只写内容、数据、计算、组件和必要的几何。颜色、线型、控件、表格、留白按通用规则切换。点工具栏的「原文」可看当前样例。</p>
  <p>这是 0.7 组件方案的离线研究。五道问题及数据为自拟，固定原文在生成文件时预编译。未接入 DSH、模型或通用沙箱。明暗色和窄屏均为模拟。三种视觉方向是独立提案。</p>
 </>
}
function Sources({s}){
 const [copied,done]=useState(false),ref=useRef()
 async function copy(){
  try{await navigator.clipboard.writeText(s.raw);done(true)}
  catch(e){const r=document.createRange(), sel=window.getSelection();r.selectNodeContents(ref.current);sel.removeAllRanges();sel.addRange(r);done(document.execCommand('copy'))}
 }
 return <>
  <h2>{s.title} · 回答原文</h2>
  <p>{s.note}</p>
  {s.input&&<p class="user-input">题目附带的数据　{s.input}</p>}
  <section class="dict">
   {!!s.tags.length&&<details class="caps" open><summary>谁负责什么 · {s.tags.length} 项内置能力</summary><Coverage s={s}/></details>}
   {!!s.hooks.length&&<div>状态与关联　<b>{s.hooks.join(' · ')}</b></div>}
   {!!s.custom.length&&<div>临时定义　<b>{s.custom.join(' · ')}</b></div>}
  </section>
  <div class="source-head"><strong>{s.tags.length?'Markdown + dsh-live v1':'Markdown'}</strong><button onClick={copy}><I n={copied?'check':'copy'} size={15}/>{copied?'已复制':'复制原文'}</button></div>
  <pre ref={ref}>{s.raw}</pre>
  <p>原文和数据来自同一份样例。没有题目专用 HTML 或 CSS。离线预编译仅处理这些经检查的固定样例。</p>
 </>
}
function Drawer({type,s,close}){
 const r=useRef()
 useLayoutEffect(()=>{r.current.showModal();return ()=>{if(r.current)r.current.close()}},[])
 return <dialog ref={r} aria-label={type==='source'?'回答原文':'研究说明'} onCancel={close} onClick={e=>{if(e.target===r.current)close()}}>
  <article><header><div>GenUI &nbsp; / &nbsp; {type==='source'?'原文':'视觉研究'}</div><Tool txt="关闭" icon="close" click={close}/></header>
   {type==='source'?<Sources s={s}/>:<Notes/>}
  </article>
 </dialog>
}
function Sheet({id,mode,skin,choose,narrow}){
 const [sort,order]=useState(null)
 const s=specs[id], tree=posts[id]()
 return <main class={mode?'columns':narrow?'narrow':'single'}>
  {(mode?[0,1,2]:[skin]).map(i=>
   <System.Provider value={{skin:i,sort,order}} key={mode?i:'one'}>
    <article class={'example skin'+i} data-skin={i}>
     {mode&&<button class="variant" onClick={()=>choose(i)}><Tag i={i}/><span>{themes[i][1]}</span><I n="arrow" size={16}/></button>}
     <div class="conversation">
      <div class="user">{s.q}</div>
      <div class="answer">{tree}</div>
     </div>
    </article>
   </System.Provider>)}
 </main>
}
const boot=new URLSearchParams(location.hash.slice(1))
function Study(){
 const [id,setId]=useState(Math.max(0,specs.findIndex(t=>t.id===boot.get('q'))))
 const [skin,setSkin]=useState(Math.min(2,Math.max(0,Number(boot.get('v'))||0)))
 const [mode,compare]=useState(boot.has('compare')||(!boot.size&&innerWidth>=1110)), [narrow,thin]=useState(boot.has('thin'))
 const [night,dark]=useState(boot.has('night')), [drawer,show]=useState(''),[ver,reset]=useState(0)
 const s=specs[id]
 useEffect(()=>{window.scrollTo(0,0);const m=document.querySelector('main');if(m)m.scrollLeft=0},[id,mode])
 const pick=t=>{setId(t);show('')}
 const choose=i=>{setSkin(i);compare(false)}
 const runDark=()=>dark(!night)
 const flip=()=>{thin(false);compare(!mode)}
 return <div class={'lab'+(mode?' comparing':'')+(night?' dark':'')}>
  <aside class="rail">
   <div class="brand"><Mark/>GenUI<small>0.9</small></div>
   <div class="navlabel">回答样本</div>
   <nav>{specs.map((item,i)=><button class="item" key={i} aria-pressed={id===i} onClick={()=>pick(i)}><I n={item.icon}/>{item.title}</button>)}</nav>
   <div class="rail-foot">
    <button onClick={()=>show('about')}><I n="info" size={17}/>研究与组件目录</button>
   </div>
  </aside>
  <section class="stage">
   <header class="tools">
    <div class="smallnav">
     <button class="about-link" onClick={()=>show('about')} aria-label="研究与组件目录" title="研究与组件目录"><Mark/><span>组件目录</span></button>
     <label>{s.title}<I n="more" size={15}/><select aria-label="切换回答" value={id} onChange={e=>pick(+e.currentTarget.value)}>{specs.map((t,i)=><option key={i} value={i}>{t.title}</option>)}</select></label>
    </div>
    <div class="styles">
     {themes.map((t,i)=><button class="choice" title={t[1]} aria-pressed={!mode&&i===skin} onClick={()=>choose(i)} key={i}><Tag i={i}/></button>)}
     <button class="choice pair" title="三种设计同步查看" aria-pressed={mode} onClick={flip}><I n="compare" size={16}/>并排</button>
    </div>
    <div class="options">
     <Tool txt="重置本题" icon="reset" click={()=>reset(ver+1)}/>
     <span class="thin"><Tool txt="窄屏" icon="mobile" active={narrow} click={()=>{thin(!narrow);compare(false)}}/></span>
     <Tool txt={night?'浅色':'深色'} icon={night?'sun':'moon'} click={runDark}/>
     <Tool txt="原文" icon="code" withText click={()=>show('source')}/>
    </div>
   </header>
   <Sheet key={id+'-'+ver} {...{id,mode,skin,choose,narrow}}/>
  </section>
  {drawer&&<Drawer s={s} type={drawer} close={()=>show('')}/>}
 </div>
}
render(<Study/>,document.getElementById('study'))
