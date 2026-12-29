const assert=require('node:assert/strict')

exports.source=`@js
const [note,show]=useState(true)
function Reading({label,n}) {
  return <Stack><Text>{label}</Text><Theme accent="teal"><Value unit="米">{n}</Value></Theme></Stack>
}
@end

<Box>前方<Text weight="bold">两站</Text>换乘。</Box>

<Box>前方<Theme accent="teal"><Text tone="accent">两站</Text></Theme>换乘。</Box>

<Surface>
  <Grid columns={2}>
    <Reading label="总长" n={145}/>
    <Theme accent="blue"><Reading label="途经正在封闭维修的路段长度" n={25}/></Theme>
  </Grid>
  <Row><Theme accent="teal"><Icon name="info"/></Theme><Text>遇到路线临时变化时，请以车站广播和站内标识为准。</Text></Row>
</Surface>

<Grid>
  <Surface><Reading label="路程" n={14}/></Surface>
  <Surface><Theme accent="teal"><Reading label="本周已经完成的累计路程" n={10}/></Theme></Surface>
</Grid>

<Grid columns={2} min={192}>
  <Stack gap={19}><Text size={16}>时长</Text><Value size={18}>{45}</Value></Stack>
  <Reading label="路程" n={10}/>
</Grid>

<Row wrap={true}><Icon name="info"/><Text>遇到路线临时变化时，请以车站广播和站内标识为准。</Text></Row>

<Row><Theme accent="blue"><Value unit="米">{30}</Value></Theme><Text>还需前进 <Value unit="米">{2}</Value></Text></Row>

<Grid><Reading label="长数字" n={1234567891234}/><Reading label="短数字" n={10}/></Grid>

<Grid><Stack><Text>高精度</Text><Value size={36} digits={17} unit="米">{1234567891234}</Value></Stack></Grid>

<Grid>
  <Value unit="%">{36}</Value>
  <Theme accent="teal"><Value tone="accent" unit="°C">{23}</Value></Theme>
  <Value unit="个工作日">{3}</Value>
</Grid>

<Box fill="#235449" pad="md">
  <Reading label="剩余路程" n={28}/>
  <Surface><Reading label="换乘距离" n={21}/></Surface>
</Box>

<Box>这一段话后面跟一个较长的读数<Value unit="公里">{1234567}</Value>。</Box>

<Row gap="lg">
  <Reading label="起点" n={24}/>
  <Theme accent="teal">
    <Stack>
      <Text>已经完成维修的路段总长度</Text>
      <Value unit="米">{30}</Value>
      {note && <Text>仅计算可以通过的路段</Text>}
    </Stack>
  </Theme>
  <Reading label="终点" n={45}/>
</Row>

<Grid min={120}>
  <Stack><Text>平均</Text><Value>{41}</Value>{note && <Text>只算工作日</Text>}</Stack>
  <Reading label="本月已经完成的总长度" n={73}/>
</Grid>

<Row justify="start"><Reading label="东" n={1}/><Reading label="西" n={2}/></Row>

<Press onPress={()=>show(!note)}>切换说明</Press>`

exports.exercise=async(page,f)=>{
  const live=f.locator('.live')
  for(const width of [664,320]){
    await page.setViewportSize({width,height:850})
    const result=await live.evaluate(root=>{
      const all=(node,selector)=>Array.from(node.querySelectorAll(selector))
      const box=node=>node.getBoundingClientRect()
      const font=node=>parseFloat(getComputedStyle(node).fontSize)
      const [plain,themed]=root.children
      const [direct,panels,fixed,long,precision,compact]=all(root,'.grid')
      const [percentage,temperature,days]=all(compact,'.value')
      const gap=node=>box(node.querySelector('small')).left-box(node.querySelector('b')).right
      const foreground=node=>getComputedStyle(node).color
      const card=compact.nextElementSibling
      const inline=card.nextElementSibling.querySelector('.value')
      const [note,wrapped,summary]=all(root,'.row')
      const readings=grid=>all(grid,'.value').map(node=>box(node).top)
      const icon=box(note.querySelector('svg')),text=box(note.querySelector('.txt'))
      const digits=document.createRange()
      digits.selectNodeContents(long.querySelector('b'))
      return {
        sentences:[plain,themed].map(n=>n.querySelectorAll('p').length===1 &&
          box(n).height<=parseFloat(getComputedStyle(n).lineHeight)+1),
        auto:[readings(direct),readings(panels)],fixed:all(fixed,'.stack').map(node=>box(node).top),
        gap:getComputedStyle(fixed.querySelector('.stack')).gap,
        fixedFonts:[font(fixed.querySelector('.txt')),font(fixed.querySelector('.value'))],
        iconBesideText:icon.right<text.left && icon.bottom>text.top,
        wrap:getComputedStyle(wrapped).flexWrap,
        sizes:all(summary,'.value').map(font),
        values:readings(compact),
        gaps:[gap(percentage),gap(temperature),gap(days)],
        singleLine:box(days.querySelector('small')).height<font(days.querySelector('small'))*1.5,
        colors:all(card,'.metric-label,b,small').map(foreground),
        inlineTogether:box(inline.querySelector('small')).top<box(inline.querySelector('b')).bottom,
        unitBottom:box(precision.querySelector('small')).bottom-box(precision.querySelector('b')).bottom,
        numberLines:digits.getClientRects().length,
        unitOnLine:box(long.querySelector('small')).top<box(long.querySelector('b')).bottom
      }
    })
    assert(result.sentences.every(Boolean))
    for(const [a,b] of result.auto)assert(Math.abs(a-b)<1)
    assert.equal(result.fixed[0]===result.fixed[1],width===664)
    assert.equal(result.gap,'19px')
    assert.deepEqual(result.fixedFonts,[16,18])
    assert(result.iconBesideText)
    assert.equal(result.wrap,'wrap')
    assert(result.sizes[0]>result.sizes[1])
    assert.equal(result.numberLines,1)
    assert(result.unitOnLine)
    assert(result.values.every(y=>Math.abs(y-result.values[0])<1))
    assert(result.gaps[0]<result.gaps[2] && result.gaps[1]<result.gaps[2])
    assert(result.singleLine && result.inlineTogether)
    assert(Math.abs(result.unitBottom)<8)
    const [first,value,unit,label,inner,detail]=result.colors
    assert.equal(first,value)
    assert.equal(unit,value)
    assert.notEqual(label,inner)
    assert.equal(detail,label)
  }
  const positions=()=>live.evaluate(root=>{
    const [row,explicit]=Array.from(root.querySelectorAll('.row')).slice(-2)
    const grid=Array.from(root.querySelectorAll('.grid')).at(-1)
    const box=n=>n.getBoundingClientRect()
    const tops=n=>Array.from(n.querySelectorAll('.value'),v=>box(v).top)
    const spread=n=>(box(n.lastElementChild).left-box(n).left)/box(n).width
    return {numbers:[tops(row),tops(grid)],auto:spread(row),explicit:spread(explicit)}
  })
  for(const width of [320,664]){
    await page.setViewportSize({width,height:850})
    const before=await positions()
    assert(before.auto>.6 && before.explicit<.3)
    for(const values of before.numbers)assert(Math.max(...values)-Math.min(...values)<1)
    await f.getByRole('button',{name:'切换说明'}).click()
    await f.getByText('只算工作日').waitFor({state:width===320?'detached':'visible'})
    const after=await positions()
    assert.deepEqual(after.numbers[0],before.numbers[0])
    for(const values of after.numbers)assert(Math.max(...values)-Math.min(...values)<1)
  }
  // A status should occupy the same place as the reading it replaces.
  await page.evaluate(src=>setSource(src),`@js
const [ready,toggle]=useState(false)
function Status(){
  return <Stack><Text>方向</Text>{ready?<Value unit="°">{30}</Value>:<Text>向北</Text>}</Stack>
}
@end
<Stack>
  <Theme accent="rose"><Heading>风向</Heading></Theme>
  <Grid columns={2} min={115}>
    <Surface><Stack><Heading>实时</Heading><Checkbox label="订阅"/></Stack></Surface>
    <Surface><Heading level={2}>明天</Heading></Surface>
  </Grid>
  <Row>
    <Stack><Text>距离</Text><Value unit="米">{54}</Value></Stack>
    <Theme accent="teal"><Status/></Theme>
  </Row>
  <Grid columns={2}>
    <Stack><Text>风速</Text><Value>{4}</Value></Stack>
    <Stack><Text>风力</Text><Text size={18} tone="accent">微风</Text></Stack>
  </Grid>
  <Row gap={9}><Text>气温</Text><Value unit="℃">{18}</Value></Row>
  <Stack gap={7}><Text>气压</Text><Value>{998}</Value><Text>上升</Text><Text>来自气象站</Text></Stack>
  <Row><Stack><Text>今天</Text><Text>多云</Text></Stack><Stack><Text>明天</Text><Text>下雨</Text></Stack></Row>
  <Heading>降雨</Heading>
  <Press onPress={()=>toggle(!ready)}>切换风向</Press>
</Stack>`)
  await f.getByRole('heading',{name:'实时',level:3}).waitFor()
  const inspect=()=>live.evaluate(root=>{
    const box=n=>n.getBoundingClientRect()
    const size=n=>parseFloat(getComputedStyle(n).fontSize)
    const [row,pair,prose]=root.querySelectorAll('.row')
    const [title,unit,explicit,last]=root.querySelectorAll('h2,h3')
    const [a,b]=row.querySelectorAll('.metric-label')
    const value=root.querySelector('.txt.ink-accent')
    return {
      headings:[title,unit,explicit,last].map(n=>[n.tagName,size(n)]),
      labels:[a,b,pair.querySelector('.txt'),pair.nextElementSibling.firstElementChild].map(size),
      x:box(b).x,y:box(b).y-box(a).y,explicit:size(value),gap:getComputedStyle(pair).gap,
      prose:[...prose.querySelectorAll('.txt')].map(size)
    }
  })
  for(const width of [320,664]){
    await page.setViewportSize({width,height:850})
    const before=await inspect()
    const [title,group,fixed,sibling]=before.headings
    assert.equal(title[0],'H2')
    assert.equal(group[0],'H3')
    assert(group[1]<title[1])
    assert.deepEqual(fixed,title)
    assert.deepEqual(sibling,title)
    assert(before.prose.every(size=>size===before.prose[0]))
    assert(before.labels.every(size=>size===before.labels[0] && size<before.prose[0]))
    assert.equal(before.gap,'9px')
    assert.equal(before.explicit,18)
    assert(before.x>width*.45 && Math.abs(before.y)<1)
    await f.getByRole('button',{name:'切换风向'}).click()
    await f.getByText('向北').waitFor({state:width===320?'detached':'visible'})
    assert.deepEqual(await inspect(),before)
  }
}
