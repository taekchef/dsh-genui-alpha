const assert=require('node:assert/strict')

const lightSource=tone=>`<Theme accent="${tone}">
  <Scene viewBox="0 0 480 76" alt="局部光源 ${tone}">
    <defs>
      <radialGradient id="glow">
        <stop offset="0%" stopColor="accent"/>
        <stop offset="100%" stopColor="accent" stopOpacity="0"/>
      </radialGradient>
      <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto">
        <path d="M0 0 L10 5 L0 10 Z" fill="accent"/>
      </marker>
    </defs>
    <circle cx="45" cy="38" r="35" fill="url(#glow)"/>
    <line x1="84" y1="38" x2="350" y2="38" stroke="accent" strokeWidth="2" markerEnd="url(#arrow)"/>
    <text x="370" y="43" fontSize="12">方向</text>
  </Scene>
</Theme>`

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

<Scene viewBox="0 0 600 110" alt="细线与标注">
  <g stroke="rule" stroke-width="1.5" stroke-dasharray="4 4">
    <line x1="10" y1="10" x2="590" y2="10"/>
    <line x1="10" y1="20" x2="590" y2="20" adaptive={false}/>
    <line x1="10" y1="30" x2="590" y2="30" stroke="#9456ab"/>
  </g>
  <rect x="10" y="40" width="60" height="60" fill="soft" stroke="soft"/>
  <text x="90" y="72" font-size="10">下一站</text>
  <rect x="150" y="48" width="160" height="50" fill="accent"/>
  <rect x="370" y="63" width="140" height="12" fill="accent"/>
  <text x="440" y="72.5" text-anchor="middle" font-size="10" fill="surface">换乘点</text>
</Scene>
<Scene viewBox="0 0 560 96" alt="同层双标注">
  <rect x="0" y="0" width="560" height="96" fill="surface"/>
  <g font-size="12">
    <text x="24" y="30">第一行标注</text>
    <text x="56" y="28" text-anchor="middle">小标题</text>
    <circle cx="56" cy="64" r="24" fill="soft" />
    <text x="170" y="30">固定标注</text>
    <text x="172" y="30" adaptive={false}>锁定</text>
    <text x="300" y="30" fill="muted">叠印</text>
    <text x="300" y="30">叠印</text>
    <text x="440" y="30">紧挨线</text>
    <text x="441" y="30">不能挪</text>
    <line x1="438" y1="14" x2="520" y2="14" stroke="accent"/>
  </g>
</Scene>

${lightSource('teal')}

${lightSource('amber')}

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
    const guide=f.locator('svg[aria-label="细线与标注"]')
    const [rule,fixed,literal]=await guide.locator('line').evaluateAll(nodes=>nodes.map(n=>{
      const s=getComputedStyle(n)
      const ctx=document.createElement('canvas').getContext('2d')
      ctx.fillStyle=s.stroke
      ctx.fillRect(0,0,1,1)
      return {alpha:ctx.getImageData(0,0,1,1).data[3],stroke:s.stroke,width:s.strokeWidth,dash:s.strokeDasharray}
    }))
    assert(rule.alpha>fixed.alpha)
    assert.equal(rule.width,'1.5px')
    assert.equal(rule.dash,fixed.dash)
    assert.equal(literal.stroke,'rgb(148, 86, 171)')
    assert(await guide.locator('rect').first().evaluate(n=>getComputedStyle(n).fill!==getComputedStyle(n).stroke))
    const plate=await guide.locator('rect').nth(1).boundingBox()
    const name=await guide.locator('text').first().boundingBox()
    assert(name.x+name.width<=plate.x+.5)
    assert(x.换乘点.size<=(await guide.locator('rect').last().boundingBox()).height)
    const captions=await f.locator('svg[aria-label="同层双标注"] text').evaluateAll(nodes=>nodes.map(n=>{
      const r=n.getBoundingClientRect()
      return {top:r.top,bottom:r.bottom,shift:n.style.translate}
    }))
    assert(captions[0].bottom<=captions[1].top)
    for(const c of captions.slice(2))assert.equal(c.shift,'')
    const lights=await f.locator('svg[aria-label^="局部光源"]').evaluateAll(svgs=>svgs.map(svg=>{
      const gradient=svg.querySelector('defs radialGradient'),marker=svg.querySelector('defs marker')
      const target=url=>document.getElementById(url.match(/#([^'")]+)/)?.[1])
      return {
        ids:[gradient.id,marker.id],
        local:target(getComputedStyle(svg.querySelector('circle')).fill)===gradient &&
          target(getComputedStyle(svg.querySelector('line')).markerEnd)===marker,
        stop:getComputedStyle(gradient.firstElementChild).stopColor,
        tip:getComputedStyle(marker.querySelector('path')).fill,
        fade:getComputedStyle(gradient.lastElementChild).stopOpacity
      }
    }))
    const ids=lights.flatMap(l=>l.ids)
    assert.equal(new Set(ids).size,4)
    assert(ids.every(id=>id&&id!=='glow'&&id!=='arrow'))
    assert(lights.every(l=>l.local&&l.stop===l.tip&&l.fade==='0'))
    assert.deepEqual(lights.map(l=>l.stop),dark?
      ['rgb(116, 214, 196)','rgb(255, 183, 106)']:['rgb(8, 112, 99)','rgb(152, 77, 18)'])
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
