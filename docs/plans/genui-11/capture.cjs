const {chromium}=require('playwright'),fs=require('node:fs')
;(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROMIUM||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)})
fs.mkdirSync('previews',{recursive:true})
try{
 const p=await b.newPage({viewport:{width:1440,height:1440}})
 p.setDefaultTimeout(2600)
 p.on('pageerror',e=>console.log(e.stack.slice(0,360)))
 p.on('console',e=>{if(e.type()==='error')console.log(e.text().slice(0,180))})
 await p.setContent(fs.readFileSync('out/GenUI-11.html','utf8'))
 const ids=[...require('./answers/catalog.json').map(s=>s.id),'all','rules','coverage','decision','resources']
 for(const spec of (process.argv.length>2?process.argv.slice(2):ids)){
  const [id,w=1440,night]=spec.split('/')
  await p.setViewportSize({width:1440,height:1440})
  await p.locator('.app>.nav [data-page="'+(id==='compare'?'decision':id)+'"]').click()
  if(id==='compare')await p.locator('.filters button').nth(1).click()
  if(id==='decision')await p.locator('.filters button').first().click()
  if(id==='resources'){
    await p.locator('video').evaluate(async v=>{if(v.readyState<2)await new Promise(ok=>v.addEventListener('loadeddata',ok,{once:true}));v.currentTime=3.3})
    if(await p.locator('.addfile').count())await p.locator('.addfile').click()
    if(await p.locator('.receipt .press.primary').count())await p.locator('.receipt .press.primary').click()
    await p.locator('.outcomes button').nth(2).click()
    await p.evaluate(()=>window.scrollTo(0,0))
  }
  if(!!night!==(await p.locator('.dark').count()>0))await p.locator('.actions .tool[title^="切换"]').click()
  await p.setViewportSize({width:+w,height:+w>1000?980:820})
  await p.evaluate(()=>document.fonts.ready)
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  console.log(spec,await p.evaluate(()=>[document.body.scrollWidth,document.body.scrollHeight,document.querySelector('.sample')?.clientWidth,document.querySelector('.sample')?.scrollWidth]))
  await p.screenshot({path:'previews/'+id+(+w===1440?'':w)+(night||'')+'.png',fullPage:true,animations:'disabled'})
 }
}finally{await b.close()}
})()
