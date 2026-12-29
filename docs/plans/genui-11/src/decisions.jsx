import {useState} from 'preact/hooks'
import {Select,RangeSlider,NumberField} from './kit.jsx'
const tabs=[
 ['原来的六项',[
 ['单选组与下拉','合并到 Select','同一份选项、当前键和回调即可。分段单选和原生菜单各自负责键盘行为。0.10 的 RadioGroup 写法改成 presentation="segments"。','coffee'],
 ['复选框','保留 Checkbox','勾选表示这项被纳入，开关表示某个设置是否开启。它们的值都是布尔量，但读者听到的角色、标记和操作预期不同。','press'],
 ['精确数值','保留 NumberField','未完成的文本和上一次有效数字需要同时保留。比起在每份回答中重写校验、步长和撤销，值得提供现成入口。','edit'],
 ['展开收起','保留 Disclosure','触发器与内容、焦点恢复和隐藏子树属于同一个操作。单纯用 Press 切换可见性，容易漏掉这些关系。','coffee'],
 ['分类柱','交给 Plot 的 BarMark','类别带宽、零线、缺失和负值值得统一做。轴、命中、表格联动继续复用 Plot。','balance']
 ]],
 ['本轮六类',[
 ['双端范围','独立 RangeSlider','两端各有焦点和动态边界，每次变更交付整个有序数对。若用户只需要填写起止值，两个 NumberField 就够。','range'],
 ['起止区间','图层 IntervalMark','同一行的事件有开始和结束。终点恰好碰到下一项起点时可共用一轨，真重叠才分轨。','course'],
 ['排期依赖','由回答计算','工期顺延、缓冲如何算由作者决定。把按分钟使用的区间层换成按天显示即可。','exhibit'],
 ['面积与上下界带','图层 AreaMark','给一列时填充到零。给上下两列时填充两列之间，任一边界缺测，填色就得断开。','area'],
 ['散点','扩展 DotMark','坐标仍是一对数。改用二维就近查找，重复点轮换、键盘逐项读数留给系统。','scatter'],
 ['堆叠','扩展 BarMark','显式 stack 才堆叠。选择原值还是百分比、用什么分母由回答决定。','stack'],
 ['搜索与多选','扩展 Select','输入时筛选候选，方向键移动高亮，确认时才改变选中键。已选标签沿用同一批键。','search'],
 ['多行输入','扩展 Field','保留草稿、只读与错误规则，回车用于换行。预览与撤销由回答组织。','notes'],
 ['日期与时间','扩展 Field','给日期和时分分别提供原生编辑。转换时显式指定来源和目标偏移，不能猜测地区时区。','date']
 ]],
 ['通用行为与宿主',[
 ['平移与缩放','复用 0.8 的 Viewport','范围、取消、双指中心、按钮和键盘替代交给运行时。放大一幅图不会改变其中对象的数值。','venue'],
 ['地图与真实位置','示意图可组合，定位需授权','没有定位服务时仍可画一张本地平面图。真实定位、路线数据与地图资源须有受信来源。','venue'],
 ['音视频与文件','有资源才开放','短片用原生播放控制和字幕，过期后仍有文字稿。附件由用户选择，回答不能构造本地路径。','resources'],
 ['真实发送','外部操作单独确认','本地编辑、预览和撤销不会发送。外部发送需要宿主确认对象、内容和结果。','resources']
 ]]
]
function CompareRange(){
 const [[lo,hi],change]=useState([180,300])
 const values=[160,220,260,300,380],ok=x=>x>=lo&&x<=hi
 return <section class="demoChoice compare">
  <p>两边共用同一份预算。只填金额时，两个数字框就够。想来回试几次，拖动区间看看哪些报价会被选中。</p>
  <div class="sample">
   <div class="editTypes">
    <div>
     <h3>精确填写</h3>
     <NumberField value={lo} label="最低价" unit="元" min={100} max={hi} step={10} onChange={x=>change([x,hi])}/>
     <NumberField value={hi} label="最高价" unit="元" min={lo} max={400} step={10} onChange={x=>change([lo,x])}/>
    </div>
    <div>
     <h3>拖动试选</h3>
     <RangeSlider value={[lo,hi]} onChange={change} min={100} max={400} step={10} unit="元" label="每晚预算"/>
    </div>
   </div>
   <div class="hotelMatches"><strong>{values.filter(ok).length} 家符合</strong>{values.map(x=><span class={ok(x)?'in':''} key={x}>{ok(x)?'✓ ':''}{x} 元</span>)}</div>
  </div>
  <code>{'<RangeSlider label="每晚预算" min={100} max={400} step={10} unit="元" value={price} onChange={setPrice} />'}</code>
 </section>
}
export default function Decisions({go}){
 const [variant,set]=useState('segments'),[ratio,change]=useState(15),[tab,choose]=useState(0)
 const choices=[14,15,16,17].map(n=>({value:n,label:'1∶'+n}))
 return <article class="doc decisions">
  <h1>哪些值得单独做？</h1>
  <p>原来的六种体验都保留，用四个控件和一个图层就能覆盖。本轮再建议一个双端滑杆、两个图层。双端滑杆可以晚些做。</p>
  <div class="filters">{tabs.map(([title],i)=><button key={i} aria-pressed={tab===i} onClick={()=>choose(i)}>{title}</button>)}</div>
  {tab===0?<section class="demoChoice">
   <p>先选粉水比，再换一种选法。三种外观都用 Select，选中的值和注水量会保留。</p>
   <div class="modeBtns">{[['segments','分段单选'],['menu','下拉菜单'],['search','输入搜索']].map(([k,s])=>
     <button key={k} aria-pressed={variant===k} onClick={()=>set(k)}>{s}</button>)}</div>
   <div class="sample">
    <Select label="粉水比" options={choices} presentation={variant==='segments'?'segments':'menu'} searchable={variant==='search'} value={ratio} onChange={change}/>
    <div class="choiceNote">20 克咖啡豆，需注水 <b>{20*ratio} 克</b></div>
   </div>
   <code>{'<Select '+(variant==='segments'?'presentation="segments" ':variant==='search'?'searchable ':'')+'label="粉水比" options={ratios} value={ratio} onChange={setRatio} />'}</code>
  </section>:tab===1?<CompareRange/>:<p>局部缩放可以直接试。真实定位、文件和提交都要有可信服务，点开「资源与授权」能看到拒绝和超时的差别。</p>}
  <h2>{['六种体验，五个名字','一个新控件、两个新图层，还有哪些可以复用？','哪些交给运行时和宿主？'][tab]}</h2>
  {tab===1&&<p>下表展开其中五类。第六类涉及地图、媒体、文件和发送。<button class="inlineLink" onClick={()=>choose(2)}>查看授权边界 →</button></p>}
  {tabs[tab][1].map(([name,how,why,example])=><section key={name} class="decision">
   <div><strong>{name}</strong><span>{how}</span></div>
   <div><p>{why}</p><button class="link" onClick={()=>go(example)}>打开样例　→</button></div>
  </section>)}
 </article>
}
