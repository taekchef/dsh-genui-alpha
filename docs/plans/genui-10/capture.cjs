const {chromium}=require('playwright'),fs=require('node:fs')
;(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROMIUM||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)})
fs.mkdirSync('previews',{recursive:true})
try{
 const p=await b.newPage({viewport:{width:1440,height:850}})
 p.setDefaultTimeout(2600)
 p.on('pageerror',e=>console.log(e.stack.slice(0,360)))
 p.on('console',e=>{if(e.type()==='error')console.log(e.text().slice(0,180))})
 await p.setContent(fs.readFileSync('out/GenUI-10.html','utf8'))
 const ids=[...require('./answers/catalog.json').map(s=>s.id),'all','rules','coverage']
 for(const spec of (process.argv.length>2?process.argv.slice(2):ids)){
  const [id,w=1440,night]=spec.split('/')
  await p.setViewportSize({width:1440,height:850})
  await p.locator('.app>.nav .navitem').nth(ids.indexOf(id)).click()
  if(!!night!==(await p.locator('.dark').count()>0))await p.locator('.actions .tool[title^="切换"]').click()
  await p.setViewportSize({width:+w,height:820})
  await p.evaluate(()=>document.fonts.ready)
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  console.log(spec,await p.evaluate(()=>[document.body.scrollWidth,document.body.scrollHeight,document.querySelector('.sample')?.clientWidth,document.querySelector('.sample')?.scrollWidth]))
  await p.screenshot({path:'previews/'+id+(+w===1440?'':w)+(night||'')+'.png',fullPage:true,animations:'disabled'})
 }
}finally{await b.close()}
})()
