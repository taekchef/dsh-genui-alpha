const assert=require('node:assert/strict')
const {setTimeout:delay}=require('node:timers/promises')

// Stop the local model at actual source boundaries. Do not advance on a
// timeout or let a final re-render mask a broken intermediate interaction.
exports.verify=async ({page,live,replies,streams,send})=>{
  const prompt='哪段水位升得快？'
  const drawing=`第二段每小时升了五厘米。

\`\`\`genui v1
@js
const rows=[{段:"甲",升幅:3},{段:"乙",升幅:5}]
const at=useInspect(rows,"段",{fallback:"甲"})
@end
<Scene viewBox="0 0 320 60" alt="两段水位">
  {rows.map((r,i)=><g key={r.段} {...at.bind(r.段)} label={r.段+"段"}>
    <rect x={i*160} y={55-r.升幅*10} width={150} height={r.升幅*10} fill={r===at.display?"accent":"soft"}/>
  </g>)}
`
  // The first selection must work before the closing Scene tag is sent.
  const feedback='</Scene>\n\n当前查看 {at.display.段}，升幅 {at.display.升幅} 厘米\n\n'
  const table='<Table data={rows} columns={["段","升幅"]} inspect={at}/>\n'
  const closing='```\n\n以上是相邻读数的差值。'
  replies[prompt]=drawing+feedback+table+closing
  const head=Promise.withResolvers(),first=Promise.withResolvers(),second=Promise.withResolvers(),tableReady=Promise.withResolvers()
  const chunks=[]
  // Record phases only. This test page is disposed at the end of --stream.
  await page.evaluate(()=>{
    const post=Worker.prototype.postMessage
    window.sentPhases=[]
    Worker.prototype.postMessage=function(message,...rest){
      if(message?.type==='source' && typeof message.body==='string')window.sentPhases.push(message.phase)
      return post.call(this,message,...rest)
    }
  })
  streams.set(prompt,async (_,sendChunk)=>{
    const emit=text=>{chunks.push(text);sendChunk(text)}
    const start=drawing.indexOf('<Scene')
    emit(drawing.slice(0,start))
    await head.promise
    // Many wire deltas, one complete layer. The click must survive the next
    // update, and no skipped paint may shorten the persisted reply.
    for(const part of drawing.slice(start).match(/[\s\S]{1,7}/gu)) emit(part)
    await first.promise
    emit(feedback+table.slice(0,10))
    await second.promise
    emit(table.slice(10))
    await tableReady.promise
    for(const c of closing.slice(0,3)){await delay(90);emit(c)}
    // Let Markdown drop the final newline before it sees the text after
    // the closing fence. This must not schedule a shorter open program.
    await delay(320)
    emit(closing.slice(3))
  })
  try {
    await send(prompt)
    const root=live.first(),frame=root.frameLocator('iframe')
    await frame.locator('#root').waitFor({state:'attached',timeout:15000})
    assert.deepEqual(await page.evaluate(()=>window.sentPhases),[])
    head.resolve()
    const target=frame.getByRole('button',{name:'乙段'})
    await target.waitFor({timeout:15000})
    const original=await target.elementHandle()
    assert.equal(await frame.locator('table').count(),0)
    await target.click()
    await page.mouse.move(0,0)
    await frame.locator('g[aria-label="乙段"][aria-pressed=true]').waitFor()
    first.resolve()
    await frame.getByText('当前查看 乙，升幅 5 厘米').waitFor()
    assert.equal(await frame.locator('table').count(),0)
    second.resolve()
    await frame.locator('tr.pin').filter({hasText:'乙'}).waitFor()
    tableReady.resolve()
    await page.getByText('以上是相邻读数的差值。',{exact:true}).waitFor()
    await frame.locator('tr.pin').filter({hasText:'乙'}).waitFor()
    assert(await original.evaluate(el=>el.isConnected && el.getAttribute('aria-pressed')==='true'))
    // The drawing, linked text and table each arrived separately.
    const phases=await page.evaluate(()=>window.sentPhases)
    assert.deepEqual(phases,['open','open','open','closed'])
    await target.press('Escape')
    await frame.getByText('当前查看 甲，升幅 3 厘米').waitFor()
    await frame.getByRole('button',{name:'乙 查值'}).click()
    await frame.locator('g[aria-label="乙段"][aria-pressed=true]').waitFor()
    assert.equal(await root.getAttribute('data-state'),'ready')
    return chunks
  } finally {
    head.resolve()
    first.resolve()
    second.resolve()
    tableReady.resolve()
    streams.delete(prompt)
  }
}

// Only inspect the disposable local replay session, never the user's profile.
exports.history=(output,chunks,batch)=>{
  const {globSync,readFileSync}=require('node:fs')
  const {zstdDecompressSync}=require('node:zlib')
  const {join}=require('node:path')
  const dir=join(output,'home','.dsh','sessions')
  for(const file of globSync('**/session.v4.jsonl.zstd',{cwd:dir})){
    const records=zstdDecompressSync(readFileSync(join(dir,file))).toString().trim().split('\n')
    for(const row of records){
      const {type,data}=JSON.parse(row)
      if(type!=='assistant/message')continue
      const parts=data.stream.filter(v=>v.type==='text-chunks')
      const text=parts.flatMap(p=>p.texts)
      if(text.join('')!==chunks.join(''))continue
      for(const p of parts){
        assert(Number.isFinite(p.time0))
        assert.equal(p.dt.length,p.texts.length-1)
        assert(p.dt.every(Number.isFinite))
      }
      if(batch)assert(text.length<chunks.length)
      else assert.deepEqual(text,chunks)
      console.log('DSH stream history',chunks.length,'input deltas,',text.length,'stored')
      return
    }
  }
  assert.fail('Missing drawing in the DSH replay history')
}

exports.nested=async({page,live,replies,streams,send})=>{
  const prompt='帮我试一下贺卡上的署名。'
  const field=['署名可以直接改。','','```dsh-live v1','@js','const [who,set]=useState("星")','@end',
    '<Surface>','  <Stack>','    <Field label="署名" value={who} onChange={set}/>',''].join('\n')
  const greeting='    <Heading>来自{who}的祝福</Heading>\n'
  const tail='    <Text>生日快乐</Text>\n  </Stack>\n</Surface>\n```\n\n贺卡已写好。'
  replies[prompt]=field+greeting+tail
  const first=Promise.withResolvers(),second=Promise.withResolvers()
  streams.set(prompt,async(_,emit)=>{
    emit(field)
    await first.promise
    emit(greeting)
    await second.promise
    emit(tail)
  })
  try {
    await send(prompt)
    const root=live.nth(1), frame=root.frameLocator('iframe')
    const input=frame.getByRole('textbox')
    await input.fill('小雨',{timeout:15000})
    await input.press('ArrowLeft')
    const original=await input.elementHandle()
    const read=()=>original.evaluate(el=>{
      const {x,y,width,height}=el.getBoundingClientRect()
      return {x,y,width,height,focused:document.activeElement===el,value:el.value,
        start:el.selectionStart,end:el.selectionEnd}
    })
    const before=await read()
    assert(before.focused && before.start===1 && before.end===1)
    assert.equal(await frame.getByRole('heading').count(),0)
    first.resolve()
    await frame.getByText('来自小雨的祝福').waitFor()
    assert.deepEqual(await read(),before)
    await input.press('Backspace')
    await frame.getByText('来自雨的祝福').waitFor()
    const after=await read()
    second.resolve()
    await page.getByText('贺卡已写好。',{exact:true}).waitFor()
    await frame.getByText('生日快乐').waitFor()
    assert.deepEqual(await read(),after)
    assert.equal(await root.getAttribute('data-state'),'ready')
    await input.press('Delete')
    await frame.getByText('来自的祝福').waitFor()
  } finally {
    first.resolve()
    second.resolve()
    streams.delete(prompt)
  }
}

exports.recovery=async({page,live,replies,streams,send})=>{
  const prompt='帮我核对要带的东西，下面再画一张统计图。'
  const head=['核对一下。','','```dsh-live v1','@js','const [v,set]=useState(false)','@end','',
    '<Switch label="雨衣" value={v} onChange={set} share="雨衣"/>','',
    '<Text>{v?"已备齐":"还没带"}</Text>','',''].join('\n')
  const tail=['<LineChart series={[{name:"甲",values:[1]},{name:"甲",values:[2]}]}/>','```','','清单结束。'].join('\n')
  replies[prompt]=head+tail
  const next=Promise.withResolvers()
  streams.set(prompt,async(_,emit)=>{emit(head); await next.promise; emit(tail)})
  try {
    const index=await live.count()
    await send(prompt)
    const root=live.nth(index), frame=root.frameLocator('iframe')
    const input=frame.getByRole('switch')
    await input.click({timeout:15000})
    await frame.getByText('已备齐').waitFor()
    const handle=await input.elementHandle()
    next.resolve()
    await page.getByText('清单结束。',{exact:true}).last().waitFor()
    await root.getByText(/图表系列重名/).waitFor()
    assert.equal(await root.getAttribute('data-state'),'partial')
    assert(await handle.evaluate(el=>el.isConnected && el.getAttribute('aria-checked')==='true'))
    await input.click()
    await frame.getByText('还没带').waitFor()
    await input.click()
    await frame.getByText('已备齐').waitFor()
    assert(!await root.getByText('随下条消息附带',{exact:true}).isVisible())
    assert.equal(await root.locator('iframe[inert]').count(),0)
  } finally {
    next.resolve()
    streams.delete(prompt)
  }
}

exports.document=async({page,live,replies,streams,send})=>{
  const prompt='每件两元，我想换几个数量算算。'
  const head=['可以改数量。','','```dsh-live v1','const [n,setN]=useState(3)',
    '<Stack>', '<Slider label="件数" min={1} max={8} value={n} onChange={setN}/>',''].join('\n')
  const options='{[2,5].map(k=><Press key={k} onPress={()=>setN(k)}>{k} 件</Press>)}\n'
  const amount='\n共 **{2*n} 元**。\n\n'
  const tail='</Stack>\n\n| 件数 | 总价 |\n| --- | ---: |\n| {n} | {2*n} 元 |\n```\n\n试算完毕。'
  replies[prompt]=head+options+amount+tail
  const gates=[0,1,2].map(()=>Promise.withResolvers())
  streams.set(prompt,async(_,emit)=>{
    emit(head)
    for(const [i,part] of [options,amount,tail].entries()){
      await gates[i].promise
      emit(part)
    }
  })
  try{
    const root=live.nth(await live.count()),frame=root.frameLocator('iframe')
    await send(prompt)
    const slider=frame.getByRole('slider')
    await slider.press('ArrowRight',{timeout:15000})
    const original=await slider.elementHandle()
    gates[0].resolve()
    await frame.getByRole('button',{name:'5 件'}).waitFor()
    assert.equal(await slider.inputValue(),'4')
    gates[1].resolve()
    await frame.getByText('8 元',{exact:true}).waitFor()
    await frame.getByRole('button',{name:'5 件'}).click()
    await frame.getByText('10 元',{exact:true}).waitFor()
    assert.equal(await frame.locator('table').count(),0)
    gates[2].resolve()
    await page.getByText('试算完毕。',{exact:true}).last().waitFor()
    await frame.getByRole('cell',{name:'10 元'}).waitFor()
    assert(await original.evaluate(n=>n.isConnected && n.value==='5'))
    assert.equal(await root.getAttribute('data-state'),'ready')
  }finally{
    for(const gate of gates)gate.resolve()
    streams.delete(prompt)
  }
}

// A chunk ending in three backticks is ambiguous until the line ends.
// The HTML sandbox must execute once, and stay mounted during the reply.
exports.html=async({page,replies,streams,send})=>{
  const prompt='我想点一下试试人数。'
  const first=['同行人数。','','```dsh-ui',
    '<h3 hidden>人数测试</h3><button style="width:100%;height:50px;color:rgb(8,90,155)">1</button>',
    '<script>const b=document.querySelector("button"); b.onclick=()=>b.textContent=String(+b.textContent+1);',
    'ui.context(()=>({人数:b.textContent,颜色:getComputedStyle(b).color}))</script>','```'].join('\n')
  const parts=[first,'x\n```\n','\n核对完毕。']
  const gates=[Promise.withResolvers(),Promise.withResolvers()]
  replies[prompt]=parts.join('')
  streams.set(prompt,async(_,emit)=>{
    emit(first)
    for (const [i,gate] of gates.entries()) {await gate.promise;emit(parts[i+1])}
  })
  try {
    await page.evaluate(()=>{
      window.received=[]
      window.addEventListener('message',e=>{
        if(e.origin!=='null' || e.source!==document.querySelector('[data-genui=view] iframe')?.contentWindow)return
        if(e.data.kind==='ready'||e.data.kind==='state') window.received.push(e.data)
      })
    })
    const view=page.locator('[data-genui=view] iframe')
    await send(prompt)
    await page.locator('[data-genui=loading]').last().waitFor()
    await delay(250)
    assert.equal(await view.count(),0)
    gates[0].resolve()
    await page.waitForFunction(()=>received.some(e=>e.kind==='ready' && e.value==='人数测试'))
    const original=await view.elementHandle()
    await view.scrollIntoViewIfNeeded()
    const box=await view.boundingBox()
    await page.mouse.click(box.x+box.width/2,box.y+24)
    await page.waitForFunction(()=>received.some(e=>e.kind==='state' && e.value && JSON.parse(e.value).人数==='2'))
    await page.emulateMedia({colorScheme:'dark'})
    gates[1].resolve()
    await page.getByText('核对完毕。',{exact:true}).last().waitFor()
    await delay(300)
    assert(await original.evaluate(n=>n.isConnected))
    const messages=await page.evaluate(()=>received)
    assert.equal(messages.filter(e=>e.kind==='ready').length,1)
    assert.deepEqual(JSON.parse(messages.findLast(e=>e.kind==='state' && e.value).value),
      {人数:'2',颜色:'rgb(8, 90, 155)'})
  }finally{
    for(const gate of gates)gate.resolve()
    streams.delete(prompt)
  }
}

// A second declaration block should be able to use the value the reader
// picked before that block's JS, data or dependent output existed.
exports.sections=async ({live,replies,streams,send})=>{
  const prompt='便当',full=replies[prompt]
  const first=full.lastIndexOf('@js'),middle=full.lastIndexOf('@end'),end=full.lastIndexOf('```')
  const picked=Promise.withResolvers(),resume=Promise.withResolvers(),close=Promise.withResolvers()
  streams.set(prompt,async (_,emit)=>{
    emit(full.slice(0,first))
    await picked.promise
    emit(full.slice(first,middle))
    await resume.promise
    emit(full.slice(middle,end))
    await close.promise
    emit(full.slice(end))
  })
  const frame=live.nth(await live.count()).frameLocator('iframe')
  try{
    await send(prompt)
    const input=frame.getByRole('spinbutton',{name:'每天做多少'})
    await input.waitFor({timeout:15000})
    const original=await input.elementHandle()
    await input.press('ArrowDown')
    picked.resolve()
    await delay(400)
    const value=async text=>frame.getByText(text,{exact:true}).first().waitFor()
    assert.equal(await input.inputValue(),'45')
    assert.equal(await frame.getByText('五天利润').count(),0)
    resume.resolve()
    await value('五天利润')
    const check=async ()=>{
      assert.equal(await original.evaluate(n=>n.isConnected && n.ownerDocument.activeElement===n),true)
      assert.equal(await input.inputValue(),'45')
      assert.match((await frame.locator('.live').innerText()).replace(/[\s,]/g,''),/1440元/)
    }
    await check()
    close.resolve()
    await delay(650)
    await check()
    await input.press('ArrowDown')
    await frame.getByText(/1,?436/).first().waitFor()
    await frame.getByText('每天卖得怎么样').click()
    await value('周五')
  }finally{
    picked.resolve();resume.resolve();close.resolve()
    streams.delete(prompt)
  }
}
