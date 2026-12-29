const assert=require('node:assert/strict')

exports.source=`@js
const [n,add]=useState(1)
@end

<Scene alt="星图" viewBox="0 0 400 200">
  <defs>
    <pattern id="dots" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(15)">
      <circle r="2" cx="6" cy="6" fill="accent"/>
    </pattern>
    <linearGradient id="fade" gradientTransform="rotate(0)">
      <stop offset="0" stop-color="white"/><stop offset="1" stop-color="black"/>
    </linearGradient>
    <mask id="m" mask-type="luminance"><rect width="100%" height="100%" fill="url(#fade)"/></mask>
    <path id="arc" d="M10 105 Q200 -40 390 105"/>
    <symbol id="star" viewBox="0 0 20 20"><g><path d="M10 0 L13 7 20 10 13 13 10 20 7 13 0 10 7 7Z"/></g></symbol>
  </defs>
  <rect width="400" height="200" fill="url(#dots)" mask="url(#m)" opacity=".35"/>
  <text font-size="18" text-anchor="middle">
    <textPath href="#arc" startOffset="50%">收集<tspan fill="accent" font-weight="bold">星光</tspan></textPath>
  </text>
  <circle cx={40} cy={50} r={5} opacity={0.5}>
    <animate attributeName="opacity" values="0;1;0" dur="2s" repeatCount="indefinite"/>
  </circle>
  <g onPress={()=>add(n+1)} style={{cursor:'pointer'}}>
    <title>计数{n}</title>
    <use href="#star" x="170" y="70" width="60" height="60" fill={n%2?"accent":"danger"}/>
    <text x="50%" y="164" text-anchor="middle">计数<tspan dx=".3em">{n}</tspan></text>
  </g>
</Scene>

<Scene alt="路径" viewBox="0 0 400 45">
  <defs><path id="arc" d="M20 20H380"/></defs>
  <use href="#arc" stroke="rule"/>
</Scene>

<Scene alt="自适应边界">
  <g transform="translate(-180,20)">
    <rect x="-40" y="-70" width={n*260} height={140} fill="soft"/>
    <text x="0" y="0" font-size="14">西面</text>
  </g>
</Scene>`

exports.exercise=async (page,f)=>{
  const first=f.locator('svg[aria-label="星图"]')
  const second=f.locator('svg[aria-label="路径"]')
  const id=await first.locator('defs > path').getAttribute('id')
  assert.notEqual(id,await second.locator('defs path').getAttribute('id'))
  assert.equal(await second.locator('use').getAttribute('href'),'#'+await second.locator('defs path').getAttribute('id'))
  const arc=first.locator('textPath')
  assert.equal(await arc.getAttribute('href'),'#'+id)
  assert(await arc.evaluate(n=>n.getBBox().width>40 && n.querySelector('tspan').getComputedTextLength()>15))
  const masked=first.locator('rect[mask]')
  for(const [attr,def] of [['mask','mask'],['fill','pattern']]){
    assert.equal(await masked.getAttribute(attr),'url(#'+await first.locator(def).getAttribute('id')+')')
  }
  assert.equal(await first.locator('mask rect').getAttribute('fill'),'url(#'+await first.locator('linearGradient').getAttribute('id')+')')
  assert.equal(await first.locator('mask rect').getAttribute('width'),'100%')
  assert.equal(await first.locator('g[role=button] text').evaluate(el=>el.x.baseVal[0].value),200)
  const fitted=f.locator('svg[aria-label="自适应边界"]')
  const fits=()=>fitted.evaluate(el=>{
    const {x,y,width,height}=el.getBBox(), b=el.viewBox.baseVal
    return b.x<x && b.y<y && x+width<b.x+b.width && y+height<b.y+b.height
  })
  assert(await fits())
  const glow=first.locator('circle > animate')
  assert.equal(await glow.evaluate(n=>n.getSimpleDuration()),2)
  assert.equal(await first.locator('g title').textContent(),'计数1')
  assert.equal(await first.locator('g[role=button]').getAttribute('cursor'),'pointer')
  await page.emulateMedia({reducedMotion:'reduce'})
  await glow.waitFor({state:'detached'})
  assert.equal(await first.locator('circle[opacity]').getAttribute('opacity'),'0.5')
  await page.emulateMedia({reducedMotion:'no-preference'})
  await glow.waitFor({state:'attached'})
  const star=first.locator('use')
  assert(await star.evaluate(n=>n.getBBox().width===60))
  await star.click()
  await first.getByRole('button',{name:'计数2'}).press('Enter')
  await first.getByRole('button',{name:'计数3'}).waitFor()
  assert.equal(await star.getAttribute('fill'),'var(--accent)')
  assert(await fits())
  assert.equal(await first.getAttribute('viewBox'),'0 0 400 200')
}
