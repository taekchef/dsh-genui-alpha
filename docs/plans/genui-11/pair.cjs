// Export two adjacent, actual interval specimens at the standard answer width.
const {chromium}=require('playwright'),fs=require('node:fs')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)})
 try{
  const p=await b.newPage({viewport:{width:1440,height:960}})
  fs.mkdirSync('previews',{recursive:true})
  await p.setContent(fs.readFileSync('out/GenUI-11.html','utf8'))
  await p.evaluate(()=>document.fonts.ready)
  for(const id of ['course','exhibit']){
   await p.locator('.app>.nav [data-page="'+id+'"]').click()
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   await p.locator('.sheet .live').evaluate(live=>{
    const section=document.createElement('section')
    section.className='sample live flow'
    for(const child of [...live.children].slice(0,3))section.append(child.cloneNode(true))
    let tray=document.getElementById('pair')
    if(!tray){
     tray=document.createElement('div')
     tray.id='pair'
     tray.style.cssText='display:grid;grid-template-columns:664px 664px;align-items:start;gap:48px;padding:30px 32px;background:white;position:absolute;inset:0 0 auto 0;z-index:1000'
     document.querySelector('.app').append(tray)
     tray.hidden=true;tray.style.visibility='hidden'
    }
    tray.append(section)
   })
  }
  await p.evaluate(()=>{const t=document.getElementById('pair');t.hidden=false;t.style.visibility='visible'})
  await p.locator('#pair').screenshot({path:'previews/intervals.png',animations:'disabled'})
  await p.evaluate(()=>document.getElementById('pair').remove())
  await p.locator('.app>.nav [data-page="decision"]').click()
  await p.locator('.filters button').nth(1).click()
  await p.locator('.compare').screenshot({path:'previews/budget.png',animations:'disabled'})
 }finally{await b.close()}
})()
