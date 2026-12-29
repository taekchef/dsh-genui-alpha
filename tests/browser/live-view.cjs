// Run from the package root with Playwright and Chromium available.
// Local fixture routes only. DSH integration is tested separately.
const fs=require('node:fs')
const assert=require('node:assert/strict')
const resolve=name=>require.resolve(name,{paths:[process.cwd(),__dirname]})
const {buildSync}=require(resolve('esbuild'))
const {chromium}=require(resolve('playwright'))
function bundle(entry,worker=false){
  return buildSync({
    entryPoints:['src/live/'+entry+'.js'],bundle:true,write:false,platform:'browser',
    target:'es2022',minify:true,format:worker?'esm':'iife',conditions:[worker?'worker':'browser'],
    jsx:'automatic',jsxImportSource:'preact',loader:{'.css':'text'},legalComments:'none'
  }).outputFiles[0].text
}
const renderer=bundle('renderer')
const worker=bundle('worker',true)
const wasm=fs.readFileSync(resolve('@jitl/quickjs-wasmfile-release-sync/wasm'))
const folder='docs/plans/genui-11/answers/'
// Include all handbook sources when present, otherwise use the packaged examples.
const examples={order:'采购',drag:'绕行',commute:'通勤',course:'课程',light:'日落',trail:'山径',studio:'布光',oven:'烤箱',grass:'草坪',postcard:'明信片'}
const ids=fs.existsSync(folder)?fs.readdirSync(folder)
  .filter(n=>n.endsWith('.md')).map(n=>n.slice(0,-3)):[]
const extra={
  handles:require('./live-handles.cjs').source,
  movingTrack:require('./live-handles.cjs').movingTrack,
  choices:require('./live-choices.cjs').source,
  precision:require('./live-precision.cjs').source,
  documentLive:require('./live-document.cjs').source,
  dataView:require('./live-data.cjs').source,
  temporal:require('./live-temporal.cjs').source,
  menu:require('./live-menu.cjs').source,
  select32:require('./live-select32.cjs').source,
  slider32:require('./live-slider32.cjs').source,
  checks32:require('./live-checks32.cjs').source,
  button32:require('./live-button32.cjs').source,
  drawingDesign:require('./live-drawing-design.cjs').source,
  inlineDrawing:require('./live-inline-drawing.cjs').source,
  nativeSvg:require('./live-svg-native.cjs').source,
  componentSyntax:require('./live-component-syntax.cjs').source,
  sharedValues:require('./live-shared-values.cjs').source,
  compositionDesign:require('./live-composition-design.cjs').source,
  independent:require('./live-independent.cjs').source,
  chartComposition:require('./live-chart-composition.cjs').source,
  naturalComposition:require('./live-natural-composition.cjs').source,
  themedContainers:require('./live-themed-containers.cjs').source,
  layoutStream:require('./live-layout-stream.cjs').source,
  sceneStream:require('./live-scene-stream.cjs').source,
  controlFeel:require('./live-control-feel.cjs').source,
  design:`@js
function Reading({name,n}) {
  return <Stack gap="xs"><Text>{name}</Text><Theme accent="teal"><Value tone="accent" unit="米">{n}</Value></Theme></Stack>
}
function Action({name}) {
  return <Row><Theme accent="teal"><Text>{name}</Text></Theme><Press>接受</Press><Press>忽略</Press></Row>
}
@end

<Surface>
  <Grid columns={2} min={105}><Reading name="距离" n={24}/><Reading name="海拔" n={100}/></Grid>
  <Text>剩余 <Value unit="米">{3}</Value></Text>
</Surface>

<Stack><Action name="短"/><Action name="更长的标签"/></Stack>

<Row><Press variant="primary">确定</Press><Theme accent="teal"><Press variant="primary">继续</Press></Theme></Row>

<Surface pad={0} radius={0} tone="inverse"><Stack><Text size={15} tone="body">手动</Text><Value size={16}>{42}</Value></Stack></Surface>`,
  resolution:`@js
const year=[{x:1672531200000,y:2},{x:1704067200000,y:4},{x:1735689600000,y:6}]
const ms=year.map((r,i)=>({x:year[0].x+i,y:r.y}))
@end

<LineChart data={year} x="x" y={["y"]} xType="time"/>

<LineChart data={ms} x="x" y={["y"]} xType="time"/>`,
  grid:`@js
function Tile({name}){return <Surface><Text>{name}</Text></Surface>}
const labels=["甲","乙","丙"].map(name=><Tile key={name} name={name}/>)
@end

<Grid columns={3}>{labels}</Grid>

<Grid columns={3} min={192}>{labels}</Grid>

<Grid columns={2}>
  <Surface><Text>一</Text><Value>{10}</Value></Surface>
  <Surface><Text>二</Text><Value>{20}</Value></Surface>
</Grid>`,
  motion:require('./live-motion.cjs').source,
  transfer:require('./live-transfer.cjs').source,
  viewport:require('./live-viewport.cjs').source,
  regions:require('./live-scene.cjs').source,
  controls:require('./live-controls.cjs').source,
  map:`@js
const rows=[{区号:"A",余量:3},{区号:"B",余量:9}]
const at=useInspect(rows,"区号")
function Zone({i,r}) {
  return <g {...at.bind(r.区号)}>
    <rect x={10+i*110} y="5" width="100" height="50" fill={at.display===r?"accent":"#ccc"}/>
    <text x={60+i*110} y="34" textAnchor="middle">{r.区号}</text>
  </g>
}
@end

<Scene viewBox="0 0 230 60" alt="分区">
  {rows.map((r,i)=><Zone key={r.区号} i={i} r={r}/>)}
</Scene>

{at.display ? "余量 "+at.display.余量 : "请选择"}

<Table data={rows} columns={["区号","余量"]} inspect={at}/>`,
  svg:`<Scene viewBox="0 0 300 120" alt="文字与继承">
  <text x="12" y="25">起点</text>
  <g text-anchor="end" font-size="13" font-weight="400">
    <text x="280" y="48">靠右</text>
    <text x="120" y="68" textAnchor="middle" fontSize="18">居中</text>
  </g>
  <Label at={[150,102]}>标签</Label>
</Scene>`,
  seriesKeys:`@js
const [all,setAll]=useState(true)
const rows=[{x:"甲",y:3},{x:"乙",y:4},{x:"丙",y:2}]
@end

<Switch label="显示全部" value={all} onChange={setAll} />

<LineChart title="y" unit="米" data={all ? rows : rows.slice(1)} x="x" y={["y"]} />`,
  pages:`@js
const rows=Array.from({length:107},(_,i)=>({序号:i+1,剩余:106-i}))
@end

<Table title="按剩余数排序" data={rows} sortable columns={["序号","剩余"]} />`,
  zoom:`@js
const [point,save]=useState([120,60])
const handle=useDrag(point,{label:"改变位置",onCommit:save})
@end

<Viewport pan zoom>
  <Scene box={[0,0,240,120]} alt="可移动的端点">
    <Line a={[30,60]} b={handle.point}/>
    <Group>
      <Dot at={handle.point} r={5} {...handle.bind} />
      <Label at={handle.point}>{point[0]}</Label>
    </Group>
  </Scene>
</Viewport>

{point[0].toFixed(1)} / {point[1].toFixed(1)}`,
  linked:`@js
const rows = [{id:0,x:"第一",t:1714300000000,y:42},{id:"0",x:"第二",t:1714310000000,y:32}]
const a=useInspect(rows, "id", {fallback:"0"})
@end

<Theme accent="#EEEEFF">
  <Row>
    {rows.map(r=><Press key={r.id} {...a.bind(r.id)}>{r.x}</Press>)}
  </Row>
  <Value tone="accent" size="title">{a.display.y}</Value>
</Theme>

<LineChart data={rows} x="t" xType="time" timeZone="Asia/Shanghai" y={["y"]} inspect={a}/>

<LineChart values={[1,null,2,5]} label="温度"/>

<LineChart series={[{name:"甲",values:[1,3,4]},{name:"乙",values:[4,2,null]}]}/>

<LineChart series={[{name:"本月各区域场馆总客流量",values:[2025,3650]},{name:"上月各区域场馆总客流量",values:[1200,3200]}]} unit="人次"/>
`
}

function body(id){
  if(Object.hasOwn(extra,id))return extra[id]
  const file=Object.hasOwn(examples,id)?'examples/live/'+examples[id]+'.md':folder+id+'.md'
  return fs.readFileSync(file,'utf8').split('```dsh-live v1\n')[1].split('\n```')[0]
}

async function run(){
  const executablePath=process.env.CHROMIUM||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)
  const browser=await chromium.launch({executablePath,headless:true})
  try {
    const page=await browser.newPage({viewport:{width:664,height:850}})
    const errors=[]
    page.setDefaultTimeout(3500)
    page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
    page.on('console',e=>{if(e.type()==='error'){console.error(e.text());errors.push(e.text())}})
    const assets={
      '/':['text/html','<!doctype html><meta charset="utf-8"><style>body{margin:0}iframe{display:block;width:100%;height:850px;border:none}</style><body>'],
      '/worker.mjs':['text/javascript',worker],'/engine.wasm':['application/wasm',wasm]
    }
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()),entry=assets[url.pathname]
      if(url.origin!=='https://live.test'||!entry){errors.push('unexpected request');return route.abort()}
      const [contentType,body]=entry
      return route.fulfill({contentType,body})
    })
    await page.goto('https://live.test/')
    const hash=require('node:crypto').createHash('sha256').update(renderer).digest('base64')
    const csp="default-src 'none'; script-src 'sha256-"+hash+
      "'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; connect-src 'none'"
    const frameHtml='<!doctype html><html data-channel="test" lang="zh"><head><meta charset="utf-8">'+
      '<meta http-equiv="Content-Security-Policy" content="'+csp+'"></head>'+
      '<body><main id="root"></main><script>'+renderer+'</script></body></html>'
    await page.evaluate(async frameHtml=>{
      const wasm=await fetch('/engine.wasm').then(res=>res.arrayBuffer())
      let worker,port,iframe
      window.setSource=(source,phase='closed')=>{
        if(worker){worker.terminate();port.close();iframe.remove()}
        const sourceMessage={type:'source',phase,sourceRev:1,body:source}
        window.appendSource=(chunk,phase='open')=>{
          sourceMessage.body+=chunk
          sourceMessage.phase=phase
          sourceMessage.sourceRev++
          worker.postMessage(sourceMessage)
        }
        const bus=new MessageChannel()
        port=bus.port1
        const status=window.statusLog={events:[],frames:[],faults:[],commits:[]}
        worker=new Worker('/worker.mjs',{type:'module'})
        iframe=document.createElement('iframe')
        iframe.sandbox='allow-scripts'
        window.onmessage=e=>{
          if(e.data==='test'&&e.source===iframe.contentWindow)iframe.contentWindow.postMessage('test','*',[bus.port2])
        }
        port.onmessage=({data:m})=>{
          if(m.type==='ready')worker.postMessage({type:'boot',wasm})
          if(m.type==='height'||m.type==='painted')iframe.style.height=m.px+'px'
          if(m.type==='painted'){
            status.frames.push(m.frameRev)
            worker.postMessage({type:'ack',frameRev:m.frameRev})
          }
          if(m.type==='event'){status.events.push(m.event);worker.postMessage(m)}
          if(m.type==='commit')status.commits.push(m)
          if(m.type==='preview'){status.previews=(status.previews||0)+1;worker.postMessage(m)}
          if(m.type==='fault')status.faults.push(m)
        }
        worker.onmessage=({data:m})=>{
          if(m.type==='ready')worker.postMessage(sourceMessage)
          if(m.type==='frame')port.postMessage({type:'paint',frame:m.frame})
          if(m.type==='preview')port.postMessage(m)
          if(m.type==='fault')status.faults.push(m)
        }
        window.theme=dark=>{
          port.postMessage({type:'theme',dark})
          iframe.style.colorScheme=dark?'dark':'light'
          document.body.style.backgroundColor=dark?'#151c25':'white'
        }
        iframe.srcdoc=frameHtml
        document.body.appendChild(iframe)
      }
    },frameHtml)
    const f=page.frameLocator('iframe')
    const screen=process.env.SCREENSHOTS
    if(screen)fs.mkdirSync(screen,{recursive:true})
    for(const id of (process.argv.length>2?process.argv.slice(2):new Set([...ids,...Object.keys(examples),...Object.keys(extra)]))){
      await page.evaluate(body=>setSource(body),body(id))
      await page.waitForFunction(()=>statusLog.frames.length||statusLog.faults.length)
      const faults=await page.evaluate(()=>statusLog.faults)
      if(faults.length){console.error(id,faults);errors.push(id);continue}
      const view=page.frames()[1]
      for(const [width,dark] of [[320,false],[375,true],[664,false]]){
        await page.setViewportSize({width,height:850})
        await page.evaluate(dark=>theme(dark),dark)
        await view.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(ok)))))
        await view.waitForFunction(dark=>document.documentElement.dataset.theme===(dark?'dark':'light'),dark)
        await view.locator('#root > .content').waitFor({state:'visible'})
        const overflow=await view.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)
        if(overflow>1){console.error('Overflow',id,width,overflow);errors.push(id+' overflow')}
        if(screen) {
          await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))
          await page.locator('iframe').screenshot({path:screen+'/'+id+'-'+width+'.png'})
        }
      }
      try{ await exercise(id,page,f) }catch(e){console.error(e);errors.push(id)}
      const status=await page.evaluate(()=>statusLog)
      console.log(id,'frames',status.frames.length,'events',status.events.length,'faults',status.faults)
      if(status.faults.length)errors.push(id+' faults')
    }
    assert.deepEqual(errors,[])
  } finally {await browser.close()}
}
async function exercise(id,page,f){
  const by=s=>f.locator(s)
  const choose=async index=>{
    await by('.select-box').click()
    await f.getByRole('option').nth(index).click()
  }
  const text=s=>f.getByText(s,{exact:false}).first().waitFor()
  const button=s=>f.getByRole('button',{name:s}).first().click()
  const slider=()=>by('input[type=range]').first()
  const toggle=()=>f.getByRole('switch').first().click()
  switch(id) {
    case 'handles':return require('./live-handles.cjs').exercise(page,f)
    case 'movingTrack':return require('./live-handles.cjs').exerciseTrack(page,f)
    case 'choices':return require('./live-choices.cjs').exercise(page,f)
    case 'precision':return require('./live-precision.cjs').exercise(page,f)
    case 'documentLive':return require('./live-document.cjs').exercise(page,f)
    case 'dataView':return require('./live-data.cjs').exercise(page,f)
    case 'temporal':return require('./live-temporal.cjs').exercise(page,f)
    case 'menu':return require('./live-menu.cjs').exercise(page,f)
    case 'postcard': {
      const svg=by('.scene svg')
      await f.getByRole('radio',{name:'月夜'}).press('Space')
      await by('.scene svg[aria-label^="月夜"]').waitFor()
      await slider().press('End')
      await by('.scene svg[aria-label*="100%"]').waitFor()
      const paths=await svg.locator('path').count()
      await toggle()
      await f.getByRole('checkbox',{name:'松林'}).press('Space')
      await by('.scene svg:not([aria-label*="松林"])').waitFor()
      assert(await svg.locator('path').count()<paths-10)
      await button('换一景')
      await by('.scene svg[aria-label^="晨曦"]').waitFor()
      await button('还原')
      await by('.scene svg[aria-label^="落日"]').waitFor()
      assert.equal(await slider().inputValue(),'20')
      assert.equal(await by('[role=switch]').getAttribute('aria-checked'),'true')
      break
    }
    case 'select32':return require('./live-select32.cjs').exercise(page,f)
    case 'slider32':return require('./live-slider32.cjs').exercise(page,f)
    case 'checks32':return require('./live-checks32.cjs').exercise(page,f)
    case 'button32':return require('./live-button32.cjs').exercise(page,f)
    case 'drawingDesign':return require('./live-drawing-design.cjs').exercise(page,f)
    case 'inlineDrawing':return require('./live-inline-drawing.cjs').exercise(page,f)
    case 'nativeSvg':return require('./live-svg-native.cjs').exercise(page,f)
    case 'componentSyntax':return require('./live-component-syntax.cjs').exercise(page,f)
    case 'sharedValues':return require('./live-shared-values.cjs').exercise(page,f)
    case 'compositionDesign':return require('./live-composition-design.cjs').exercise(page,f)
    case 'independent':return require('./live-independent.cjs').exercise(page,f)
    case 'chartComposition':return require('./live-chart-composition.cjs').exercise(page,f)
    case 'naturalComposition':return require('./live-natural-composition.cjs').exercise(page,f)
    case 'themedContainers':return require('./live-themed-containers.cjs').exercise(page,f)
    case 'layoutStream':return require('./live-layout-stream.cjs').exercise(page,f)
    case 'sceneStream':return require('./live-scene-stream.cjs').exercise(page,f)
    case 'controlFeel':return require('./live-control-feel.cjs').exercise(page,f)
    case 'design': {
      const panel=by('.surface').first()
      for(const [width,dark] of [[664,false],[329,true]]){
        await page.setViewportSize({width,height:850})
        await page.evaluate(dark=>theme(dark),dark)
        await by('html[data-theme='+(dark?'dark':'light')+']').waitFor()
        await by('.primary').first().evaluate(async el=>{
          getComputedStyle(el).backgroundColor
          await Promise.all(el.getAnimations().map(a=>a.finished))
        })
        const read=selector=>by(selector).evaluateAll(nodes=>nodes.map(n=>{
          const s=getComputedStyle(n)
          return {font:parseFloat(s.fontSize),color:s.color,bg:s.backgroundColor,x:n.getBoundingClientRect().x}
        }))
        const [a,b,inline,explicit]=await read('.value')
        const [label]=await read('.metric-label')
        assert(a.font>inline.font && a.font===b.font && label.font<inline.font)
        assert.equal(inline.font,14)
        assert.equal(explicit.font,16)
        assert.equal(await by('.inverse').evaluate(n=>getComputedStyle(n).padding),'0px')
        assert.equal(await panel.evaluate(n=>getComputedStyle(n).borderRadius),'16px')
        const [plain,accent]=await read('.primary')
        assert.equal(plain.bg,inline.color)
        assert.equal(accent.bg,a.color)
        assert.notEqual(accent.bg,plain.bg)
        const actions=await read('.action-label + .press, .row .theme + .press')
        assert.equal(actions.length,2)
        assert.equal(actions[0].x,actions[1].x)
        assert(await panel.evaluate(n=>n.scrollWidth<=n.clientWidth+1))
      }
      break
    }
    case 'resolution': {
      const charts=by('.chart')
      for(const i of [0,1]){
        const chart=charts.nth(i)
        const ticks=await chart.locator('text.tick[text-anchor="middle"]').allTextContents()
        assert.equal(new Set(ticks).size,3)
        const h=await by('body').evaluate(n=>n.scrollHeight)
        await chart.press('End')
        await chart.press('Enter')
        const tip=by('.chart-tip.fixed')
        await tip.filter({hasText:i?'.002':'2025'}).waitFor()
        assert.equal(await by('body').evaluate(n=>n.scrollHeight),h)
        await tip.getByRole('button',{name:'取消固定'}).click()
        await tip.waitFor({state:'detached'})
      }
      break
    }
    case 'grid': {
      // Count visible cells in the first line, including wrapping readings.
      const widths=()=>by('.grid').evaluateAll(nodes=>nodes.map(el=>{
        const top=el.firstElementChild.getBoundingClientRect().top
        return [...el.children].filter(c=>Math.abs(c.getBoundingClientRect().top-top)<1).length
      }))
      assert.deepEqual(await widths(),[3,3,2])
      await page.setViewportSize({width:340,height:850})
      assert.deepEqual(await widths(),[3,1,2])
      await page.setViewportSize({width:230,height:850})
      assert.deepEqual(await widths(),[2,1,1])
      return
    }
    case 'motion': return require('./live-motion.cjs').verify(page,f)
    case 'studio': return require('./live-studio.cjs').exercise(page,f,{isolated:true})
    case 'grass': return require('./live-preview.cjs').grass(page,f)
    case 'oven': {
      const bread=f.getByRole('button',{name:'面包'}), veg=f.getByRole('button',{name:'蔬菜'})
      await text('还得再等 30 分钟')
      await bread.dragTo(veg)
      await text('正好开饭')
      assert.deepEqual(await by('.grid [data-pick]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label'))),['面包','饼干','蔬菜'])
      await veg.press('Enter')
      await bread.press('Space')
      await text('还得再等 30 分钟')
      return
    }
    case 'transfer': return require('./live-transfer.cjs').verifyTransfer(page,f)
    case 'viewport': return require('./live-viewport.cjs').verifyViewport(page,f)
    case 'trail': {
      const stop=f.getByRole('button',{name:'风口'})
      await stop.click()
      await by('.meter[aria-valuenow="1"]').waitFor()
      assert(await stop.evaluate(el=>el.matches(':focus-visible')||getComputedStyle(el).outlineStyle==='none'))
      const task=f.getByRole('checkbox',{name:/风口/})
      assert(await task.isChecked())
      await task.press('Space')
      await by('.meter[aria-valuenow="0"]').waitFor()
      assert.equal(await stop.getAttribute('aria-pressed'),'false')
      await stop.press('Enter')
      await by('.meter[aria-valuenow="1"]').waitFor()
      assert(await stop.evaluate(el=>el.matches(':focus-visible')&&getComputedStyle(el).outlineStyle!=='none'))
      break
    }
    case 'regions': return require('./live-scene.cjs').verifyRegions(page,f)
    case 'controls': return require('./live-controls.cjs').verifyControls({page,mount:f})
    case 'map': {
      const a=f.getByRole('button',{name:'区号 A'}), b=f.getByRole('button',{name:'区号 B'})
      await b.hover()
      await text('余量 9')
      await by('tr.current').filter({hasText:'B'}).waitFor()
      await b.click()
      await by('tr.pin').filter({hasText:'B'}).waitFor()
      await a.hover()
      await text('余量 9')
      await b.press('Escape')
      await text('请选择')
      await a.press('Enter')
      await by('tr.pin').filter({hasText:'A'}).waitFor()
      await text('余量 3')
      await button('B 查值')
      await by('.scene g[aria-pressed=true]').filter({hasText:'B'}).waitFor()
      await text('余量 9')
      break
    }
    case 'svg': {
      const text=await by('.scene text').evaluateAll(nodes=>nodes.map(n=>{
        const style=getComputedStyle(n)
        return [style.textAnchor,style.fontSize,style.fontWeight]
      }))
      assert.equal(text[0][0],'start')
      assert.deepEqual(text[1],['end','13px','400'])
      assert.deepEqual(text[2],['middle','18px','400'])
      assert.equal(text[3][0],'middle')
      break
    }
    case 'seriesKeys': {
      const chart=by('.chart')
      assert.equal(await by('.plot figcaption strong').textContent(),'y')
      assert.equal(await by('.plot .legend').textContent(),'米')
      assert(!await by('.chart-tip').isVisible())
      await chart.locator('circle').nth(1).click({force:true})
      const pinned=by('.chart-tip').filter({hasText:'乙'})
      await pinned.waitFor()
      await toggle()
      await chart.locator('circle').nth(2).waitFor({state:'detached'})
      await pinned.waitFor()
      break
    }
    case 'pages':
      assert.equal(await by('tbody tr').count(),50)
      await button('下一页')
      await text('51–100 / 107')
      await button('剩余')
      await text('1–50 / 107')
      assert.equal(await by('tbody td').first().textContent(),'107')
      await button('下一页')
      await button('下一页')
      await text('101–107 / 107')
      assert.equal(await by('tbody tr').count(),7)
      assert.equal(await by('tbody td').first().textContent(),'7')
      break
    case 'area':
      await toggle()
      await by('.la-bound').first().waitFor({state:'detached'})
      await by('.la-area').first().waitFor()
      break
    case 'balance':
      await choose(1)
      await text('每日收入')
      break
    case 'coffee':
      await button('增加成品重量')
      await by('.value').filter({hasText:'358'}).waitFor()
      await f.getByRole('radio',{name:'1∶16'}).check()
      await by('.value').filter({hasText:'354'}).waitFor()
      await button('为什么注水量')
      await text('每克粉留住')
      break
    case 'commute': {
      const graph=by('.chart')
      await graph.hover({position:{x:34,y:100}})
      await by('.chart-tip').filter({hasText:'07:00'}).waitFor()
      await by('tr.current').filter({hasText:'07:00'}).waitFor()
      await graph.click({position:{x:34,y:100}})
      await by('tr.pin').filter({hasText:'07:00'}).waitFor()
      await graph.press('ArrowRight')
      await graph.press('Enter')
      await by('tr.pin').filter({hasText:'07:20'}).waitFor()
      await button('地铁省时')
      await by('tbody tr:last-child').filter({hasText:'08:20'}).waitFor()
      await button('08:20 查值')
      await by('.chart-tip').filter({hasText:'缺测'}).waitFor()
      await graph.press('Escape')
      await by('tr.pin').waitFor({state:'detached'})
      // Previewing the missing value can wrap the text above this table.
      // A stationary pointer must not cause a seek/leave feedback loop.
      await page.mouse.move(1,1)
      await page.setViewportSize({width:320,height:850})
      const missing=by('tr.inspect').filter({hasText:'08:20'})
      await missing.scrollIntoViewIfNeeded()
      const box=await missing.boundingBox()
      const x=box.x+box.width/2,y=box.y+6
      const seeks=()=>page.evaluate(()=>statusLog.events.filter(e=>e.kind==='seek').length)
      const before=await seeks()
      await page.mouse.move(x,y)
      await page.waitForFunction(n=>statusLog.events.filter(e=>e.kind==='seek').length>n,before)
      await graph.evaluate(async()=>{
        for(let i=0;i<15;i++)await new Promise(requestAnimationFrame)
      })
      assert.equal(await seeks(),before+1)
      await page.mouse.click(x,y)
      await by('tr.pin').filter({hasText:'08:20'}).waitFor()
      break
    }
    case 'course':
      await f.getByRole('radio',{name:'周五下午'}).check()
      await text('课时无重叠')
      await by('.int-btn').first().click()
      await text('周一 · 高数')
      break
    case 'date':
      await f.getByRole('textbox',{name:/时间/}).fill('23:30')
      await choose(3)
      await text('2027-01-02 00:30')
      break
    case 'drag': {
      const svg=by('.scene svg'),handle=f.getByRole('button',{name:/途经点/})
      const box=await svg.boundingBox()
      const at=(x,y)=>[box.x+box.width*x/600,box.y+box.height*y/320]
      const move=(x,y)=>page.mouse.move(...at(x,y),{steps:5})
      const verify=async(x,y)=>{
        await page.frames()[1].waitForFunction(([x,y])=>{
          const near=(el,xa,ya)=>Math.abs(el.getAttribute(xa)-x)<1&&Math.abs(el.getAttribute(ya)-y)<1
          const lines=document.querySelectorAll('.scene line[stroke="#136AB3"]')
          const dot=document.querySelector('.scene circle[fill="#136AB3"]')
          return lines.length===2&&[...lines].every(line=>near(line,'x2','y2'))&&near(dot,'cx','cy')
        },[x,y])
      }
      await move(304,250)
      await page.mouse.down()
      await move(304,100)
      await verify(300,100)
      assert.equal(await page.evaluate(()=>statusLog.events.length),0)
      await by('.value b').filter({hasText:/^0\.0$/}).waitFor()
      await page.keyboard.press('Escape')
      await page.mouse.up()
      await verify(300,250)
      await text('10.0')
      assert.equal(await page.evaluate(()=>statusLog.events.length),0)
      await move(300,250)
      await page.mouse.down()
      await move(300,100)
      await page.mouse.up()
      await verify(300,100)
      await by('.value b').filter({hasText:/^0\.0$/}).waitFor()
      assert.equal(await page.evaluate(()=>statusLog.events.length),1)
      await handle.click()
      await text('已选中途经点')
      await page.mouse.click(...at(200,190))
      await verify(200,190)
      await handle.press('Shift+ArrowRight')
      await verify(210,190)
      await button('恢复初始位置')
      await verify(300,250)
      break
    }

    case 'zoom': {
      const handle=f.getByRole('button',{name:/改变位置/})
      await by('.vpWindow').press('+')
      await text('150%')
      await button('平移模式')
      assert.equal(await handle.count(),0)
      await button('退出平移')
      await handle.waitFor()
      await by('.scene svg').evaluate(async el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)))
      const svg=await by('.scene svg').boundingBox()
      await page.mouse.move(svg.x+svg.width/2,svg.y+svg.height/2)
      await page.mouse.down()
      await page.mouse.move(svg.x+svg.width*2/3,svg.y+svg.height*2/3,{steps:4})
      await page.mouse.up()
      await text('160.0 / 80.0')
      break
    }
    case 'linked': {
      await text('Asia/Shanghai')
      await button('第一')
      await by('.value b').filter({hasText:'42'}).waitFor()
      await button('第二')
      await by('.value b').filter({hasText:'32'}).waitFor()
      const traces=by('.chart')
      await traces.nth(1).press('End')
      await by('.chart-tip').filter({hasText:'温度'}).waitFor()
      await traces.nth(2).press('End')
      await by('.chart-tip').filter({hasText:'乙'}).waitFor()
      await page.setViewportSize({width:320,height:850})
      const last=traces.nth(3)
      await last.press('End')
      await last.press('Enter')
      const details=by('.chart-tip.fixed').filter({hasText:'上月各区域场馆总客流量'})
      await details.waitFor()
      assert.equal(await details.getAttribute('data-inline'),null)
      assert(await details.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      break
    }

    case 'edit': {
      const field=by('.field input'),number=by('.number input')
      // Synthetic composition verifies ordering, independent of the OS IME.
      await field.focus()
      await field.evaluate(el=>{
        el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))
        el.value='gong'
        el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}))
        el.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'Enter',isComposing:true}))
      })
      await by('.field input').evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))
      assert.equal(await page.evaluate(()=>statusLog.events.length),0)
      await field.evaluate(el=>{
        el.value='共'
        el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))
        el.dispatchEvent(new InputEvent('input',{bubbles:true}))
      })
      await text('共 · 场地费')
      assert.equal(await page.evaluate(()=>statusLog.events.length),1)
      await field.fill('共读日')
      await text('共读日 · 场地费')
      await number.fill('-')
      await number.press('Enter')
      await by('.number [role=alert]').waitFor()
      await number.press('Escape')
      assert.equal(await number.inputValue(),'8')
      await number.fill('6')
      await number.press('Enter')
      await text('40.00')
      await toggle()
      await by('input[type=range]:disabled').waitFor()
      break
    }
    case 'exhibit':
      await slider().press('ArrowRight')
      await text('开幕当天验收')
      break
    case 'geometry':
      await slider().press('End')
      await text('96.6')
      break
    case 'layout': {
      const boxes=by('.grid:not(.split) .stack')
      const tops=await boxes.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().top))
      assert.equal(new Set(tops).size,1)
      const palette=()=>by('.grid .ink-accent').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).color))
      assert.equal(new Set(await palette()).size,2)
      const before=await page.evaluate(()=>statusLog.frames.length)
      await toggle()
      // The checkbox changes optimistically. Wait for the worker's new
      // frame to paint the theme that depends on it before comparing colors.
      await page.waitForFunction(n=>statusLog.frames.length>n,before)
      const colors=await palette()
      assert.equal(new Set(colors).size,1)
      break
    }
    case 'light':
      await slider().press('Home')
      await text('18:20')
      await button('回到对齐时刻')
      await text('18:00')
      break
    case 'marks':
      await choose(3)
      await by('figure.empty').waitFor()
      await choose(4)
      await text('所有记录均缺测')
      await choose(2)
      // A constant line's SVG path has zero height despite its visible stroke.
      await by('.series-line').waitFor({state:'attached'})
      assert.match(await by('.series-line').getAttribute('d'),/^M.* L/)
      break
    case 'notes':
      assert.equal(await by('.ed-heading span').isVisible(),false)
      await by('textarea').fill('第一行\n第二行\n第三行')
      await by('.ed-heading span').filter({hasText:'3 行'}).waitFor()
      await button('更新预览')
      assert.equal(await by('.ed-heading span').isVisible(),false)
      await by('.surface').filter({hasText:'第三行'}).waitFor()
      break
    case 'order':
      await slider().press('Home')
      await text('240 份')
      await button('20 查值')
      await by('.row .value b').filter({hasText:'12'}).waitFor()
      assert.equal(await slider().inputValue(),'0')
      break
    case 'press':
      await f.getByRole('radio',{name:'骑行'}).check()
      await f.getByRole('checkbox',{name:'避开楼梯'}).uncheck()
      await button('确认路线')
      await text('已确认　西门出发，骑行')
      assert.doesNotMatch(await by('p').filter({hasText:'已确认'}).innerText(),/避开楼梯/)
      await button('撤销确认')
      await text('还没有确认路线。')
      break
    case 'range':
      await by('.duo-thumb').first().press('Home')
      await text('4 家符合预算')
      await button('查看全部 5 家')
      await text('5 家符合预算')
      break
    case 'scatter':
      assert.equal(await by('.la-hint').count(),0)
      await by('.la-duplicate').click()
      await by('tr.pin').first().waitFor()
      await by('.chart-tip.fixed').filter({hasText:'同点 1 / 2'}).waitFor()
      await by('.la-duplicate').click()
      await by('tr.pin').filter({hasText:'F'}).waitFor()
      await by('.chart-tip.fixed').filter({hasText:'同点 2 / 2'}).waitFor()
      break
    case 'search': {
      await button('移除 木框')
      await text('68')
      const search=f.getByRole('combobox')
      await search.fill('木框')
      await search.press('ArrowDown')
      await search.press('Enter')
      await text('96')
      break
    }
    case 'stack':
      await toggle()
      await text('每日构成')
      break
    case 'type':
      await by('img.raster').evaluate(el=>el.decode())
      break
    case 'venue':
      await by('.vpWindow').hover()
      await button('放大')
      await text('200%')
      await button('复位')
      await text('100%')
      const cdp=await page.context().newCDPSession(page)
      try {
        const rect=await by('.vpWindow').boundingBox()
        const touch=(type,delta)=>cdp.send('Input.dispatchTouchEvent',{type,
          touchPoints:delta?[-1,1].map((d,i)=>({id:i+1,x:rect.x+rect.width/2+d*delta,y:rect.y+100})):[]})
        await touch('touchStart',50)
        await touch('touchMove',100)
        await text('200%')
        await touch('touchCancel')
        await text('100%')
      } finally {await cdp.detach()}
      break
  }
}

run().catch(e=>{console.error(e);process.exitCode=1})
