// DSH inserts a completion row above short answers. With the pointer held,
// the frame can move even though the input has not changed at all.
exports.verify=async ({page,live,replies,streams,send})=>{
  const prompt='把途经点拖到直线上。'
  const head=['```genui v1','@js','const [p,set]=useState([150,90])','@end',
    '<Scene viewBox="0 0 300 120" alt="路线">',
    '  <line x1="0" y1="50" x2="300" y2="50" stroke="muted"/>',
    '  <Handle label="途经点" value={p} onChange={set}/>','</Scene>',''].join('\n')
  const tail='\n<Text>高度 {Math.round(p[1])}</Text>\n```'
  const gate=Promise.withResolvers()
  replies[prompt]=head+tail
  streams.set(prompt,async (_,emit)=>{emit(head);await gate.promise;emit(tail)})
  const size=page.viewportSize()
  const root=live.nth(await live.count()),frame=root.frameLocator('iframe')
  const svg=frame.locator('.scene svg')
  const at=(box,y)=>[box.x+box.width/2,box.y+y*box.height/120]
  try{
    // Fit all preceding turns so tail-following won't hide the reflow.
    await page.setViewportSize({...size,height:4096})
    await send(prompt)
    const grip=frame.getByRole('button',{name:/途经点/})
    await grip.waitFor({timeout:15000})
    const box=await svg.boundingBox()
    await page.mouse.move(...at(box,90))
    await page.mouse.down()
    await page.mouse.move(...at(box,50),{steps:4})
    await frame.getByRole('button',{name:/途经点\s+150，50/}).waitFor()
    gate.resolve()
    const value=y=>frame.getByText('高度 '+y,{exact:true}).waitFor()
    await value(50)
    const turn=await root.evaluate(n=>n.closest('[data-chat-turn]').dataset.chatTurn)
    await page.locator('[data-turn-process="'+turn+'"]').waitFor()
    const next=await svg.boundingBox()
    console.log('Host completion row displacement',next.y-box.y)
    await page.mouse.up()
    // ArrowDown reads committed state. A lingering preview cannot pass.
    await grip.press('ArrowDown')
    await value(51)
    // A new gesture must start from the new location, with no stale offset.
    await page.mouse.move(...at(next,51))
    await page.mouse.down()
    await page.mouse.move(...at(next,70),{steps:4})
    await page.mouse.up()
    await value(70)
    // Pointerup itself can carry a final, real movement without a preceding move.
    const cdp=await page.context().newCDPSession(page)
    try {
      const event=(type,y)=>{
        const [x,py]=at(next,y)
        return cdp.send('Input.dispatchMouseEvent',{type,x,y:py,button:'left',
          buttons:type==='mousePressed'?1:0,clickCount:1})
      }
      await event('mousePressed',70)
      await event('mouseReleased',85)
      await value(85)
    }finally{await cdp.detach()}
  }finally{
    await page.mouse.up()
    gate.resolve()
    streams.delete(prompt)
    await page.setViewportSize(size)
  }
}
