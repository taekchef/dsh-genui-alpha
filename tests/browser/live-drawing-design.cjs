const assert=require('node:assert/strict')

exports.source=`@js
const [reverse,swap]=useState(false)
@end

<Theme accent="teal">
  <Scene viewBox="0 0 440 206" alt="线路示意">
    <g color="accent">
      <line x1="15" x2="415" y1="50" y2="50" stroke="currentColor" vector-effect="non-scaling-stroke"/>
      <text x="12" y="30" font-size="12" fill="#008080">标注</text>
      <text x="180" y="30" font-size="12" fill="light-dark(#495566,#aaccee)">昼夜</text>
    </g>
    <g transform="translate(200 110)">
      <circle r="52" fill="#fffdf7"/>
      <text x="0" y="6" font-size="16" text-anchor="middle" fill="#273747">钟面</text>
    </g>
    <rect x="277" y="75" width="155" height="60" fill={reverse?"#101725":"#ffffff"}/>
    <text x="300" y="110" fill="body">读数</text>
    <text x="10" y="105" fill="accent">本地</text>
    <Theme scale={1.4}><text x="10" y="166" fill="accent">放大</text></Theme>
    <text x="140" y="189" fill="#999999" opacity={.45} font-size="11">水印</text>
    <text x="290" y="189" fill="#999999" stroke="white" font-size="11">轮廓</text>
  </Scene>
  <Press onPress={()=>swap(!reverse)}>切换底板</Press>
</Theme>

<Surface tone="inverse">
  <Scene viewBox="0 0 440 80" alt="局部">
    <text x="12" y="46" font-size="12" fill="#101010">局部反相</text>
  </Scene>
</Surface>

<Scene viewBox="0 0 440 58" alt="保留比例" adaptive={false}>
  <text x="10" y="40" fill="#101010" font-size="12">原样</text>
  <g adaptive>
    <text x="100" y="40" font-size="12">局部适配</text>
    <text x="260" y="40" font-size="12" adaptive={false}>固定</text>
  </g>
</Scene>

<Scene viewBox="0 0 440 122" alt="动态底板" animate>
  <rect x="12" y="12" width="150" height="50" fill={reverse?"#151517":"#ffffff"}/>
  <text x="25" y="45" font-size="14" fill="#172034">动态</text>
  <circle cx="253" cy="37" r="22" fill="#0d9488"/>
  <text x="253" y="43" text-anchor="middle" fill="white" font-size="17">A</text>
  <g font-size="13" text-anchor="middle">
    <text x="20" y="105">100</text>
    <text x="45" y="105">200</text>
    <text x="108" y="105">300</text>
  </g>
  <Theme scheme="dark"><rect x="345" y="27" width="65" height="20" fill="light-dark(blue,red)"/></Theme>
</Scene>

<Scene viewBox="0 0 800 90" alt="色块内外">
  <rect x="110" y="12" width="52" height="65" fill="soft"/>
  <text x="136" y="48" font-size="10" text-anchor="middle">月度合计</text>
  <text x="380" y="48" font-size="11">其他月份</text>
</Scene>

<Scene viewBox="0 0 900 120" alt="宽幅原图">
  <line x1="0" x2="600" y1="59" y2="65" stroke="accent" strokeWidth={3}/>
  <text x="100" y="70" font-size="12">起点</text>
  <text x="740" y="70" font-size="12">终点</text>
  <text x="420" y="70" font-size="12" adaptive={false}>坐标</text>
</Scene>`

exports.exercise=async(page,f)=>{
  const svg=f.locator('.scene svg').first()
  const read=()=>f.locator('.scene text').evaluateAll(nodes=>Object.fromEntries(nodes.map(node=>{
    const style=getComputedStyle(node)
    return [node.textContent,{ink:style.fill,size:parseFloat(style.fontSize)*node.getCTM().d,
      x:node.getAttribute('x'),raw:node.getAttribute('fill'),changed:!!node.getAttribute('style')}]
  })))
  const wait=async()=>svg.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))))
  for(const [width,dark] of [[329,true],[690,false],[329,false],[690,true],[329,true]]){
    await page.setViewportSize({width,height:850})
    await page.evaluate(dark=>theme(dark),dark)
    await f.locator('html[data-theme='+(dark?'dark':'light')+']').waitFor()
    await wait()
    const x=await read()
    const lineLabels=await f.locator('svg[aria-label="宽幅原图"] text').evaluateAll(nodes=>
      nodes.map(n=>[getComputedStyle(n).paintOrder,getComputedStyle(n).stroke]))
    assert.equal(lineLabels[0][0],'stroke')
    assert.notEqual(lineLabels[0][1],'none')
    assert.equal(lineLabels[1][1],'none')
    assert.equal(lineLabels[2][1],'none')
    const line=await svg.locator('line').evaluate(n=>[getComputedStyle(n).stroke,getComputedStyle(n).vectorEffect])
    assert.deepEqual(line,[dark?'rgb(116, 214, 196)':'rgb(8, 112, 99)','non-scaling-stroke'])
    assert.equal(x.标注.x,'12')
    assert.equal(x.标注.raw,'#008080')
    assert(x.标注.size>=11.99)
    assert.equal(x.标注.ink==='rgb(0, 128, 128)',!dark)
    assert.equal(x.昼夜.ink,dark?'rgb(170, 204, 238)':'rgb(73, 85, 102)')
    assert.equal(x.钟面.ink,'rgb(39, 55, 71)')
    assert.equal(x.局部反相.ink==='rgb(16, 16, 16)',dark)
    assert.equal(x.原样.changed,false)
    assert.equal(x.固定.changed,false)
    assert(x.局部适配.size>=11.99)
    assert.equal(x.水印.changed,false)
    assert.equal(x.轮廓.changed,false)
    assert.equal(x.A.ink,'rgb(255, 255, 255)')
    assert.equal(x[100].size,x[200].size)
    assert.equal(x[100].size,x[300].size)
    assert.equal(await f.locator('svg[aria-label="动态底板"] rect').last().evaluate(n=>getComputedStyle(n).fill),'rgb(255, 0, 0)')
    const panel=f.locator('svg[aria-label="色块内外"]')
    const box=await panel.locator('rect').boundingBox(),label=await panel.locator('text').first().boundingBox()
    assert(label.x>=box.x && label.x+label.width<=box.x+box.width)
    assert(x.其他月份.size>=11.99)
    const ticks=await f.locator('svg[aria-label="动态底板"] g[font-size] text').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()))
    assert(ticks[0].right<=ticks[1].left+.5)
    assert(x.放大.size>x.本地.size)
    if(width===329){
      assert(x.原样.size<10)
      assert(x.起点.size>=11.99&&x.起点.size===x.终点.size)
      assert(x.坐标.size<5)
    }
  }
  const a=await read()
  const toggle=async()=>{
    await f.getByRole('button',{name:'切换底板'}).click()
    await wait()
    await f.locator('svg[aria-label="动态底板"]').evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished)))
    await wait()
    return (await read()).读数.ink
  }
  const b=await toggle()
  assert.notEqual(b,a.读数.ink)
  assert.equal(b,'rgb(249, 250, 251)')
  assert.notEqual((await read()).动态.ink,a.动态.ink)
  assert.equal(await toggle(),a.读数.ink)
  assert.equal((await read()).动态.ink,a.动态.ink)
}
