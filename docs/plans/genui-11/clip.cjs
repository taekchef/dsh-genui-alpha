// Rebuild the local silent clip from the fixed, reviewed venue scene.
// Requires the already-built study, Playwright, Chromium, ffmpeg and libvpx.
const {chromium}=require('playwright'),fs=require('node:fs')
const {spawnSync}=require('node:child_process')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)})
 try{
 const p=await b.newPage({viewport:{width:1440,height:960}})
 await p.setContent(fs.readFileSync('out/GenUI-11.html','utf8'))
 await p.locator('.app>.nav [data-page="venue"]').click()
 await p.evaluate(()=>document.fonts.ready)
 const frames=await p.locator('.scene svg').evaluate(async svg=>{
   const el=svg.cloneNode(true)
   el.setAttribute('xmlns',svg.namespaceURI)
   el.setAttribute('width','720');el.setAttribute('height','360')
   el.setAttribute('stroke-linecap','round');el.setAttribute('stroke-linejoin','round')
   for(const label of el.querySelectorAll('text'))label.setAttribute('style','font:600 18px "Noto Sans CJK SC",sans-serif')
   const track=Array.from(el.querySelectorAll('polyline')).pop()
   const live=Array.from(svg.querySelectorAll('polyline')).pop(),length=live.getTotalLength()
   track.setAttribute('stroke-opacity','.38')
   const img=new Image()
   img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(el))
   await img.decode()
   const surface=document.createElement('canvas')
   surface.width=720;surface.height=360
   const g=surface.getContext('2d'),frames=[]
   for(let t=0;t<192;t++){
     g.drawImage(img,0,0)
     const n=Math.max(0,Math.min(length,(t-6)*length/170)),end=live.getPointAtLength(n)
     g.save();g.scale(1.2,1.2)
     g.beginPath()
     for(let i=0;i<=n;i+=1.5){let v=live.getPointAtLength(i);g.lineTo(v.x,v.y)}
     g.lineTo(end.x,end.y);g.lineCap='round';g.lineJoin='round';g.lineWidth=6;g.strokeStyle='#1252a4';g.stroke()
     g.beginPath();g.arc(end.x,end.y,14,0,Math.PI*2);g.fillStyle='#1252a43d';g.fill()
     g.beginPath();g.arc(end.x,end.y,8,0,Math.PI*2);g.lineWidth=3;g.strokeStyle='white';g.fillStyle='#1252a4';g.fill();g.stroke()
     g.restore()
     frames.push(surface.toDataURL('image/png').split(',')[1])
   }
   return frames
 })
 const input=Buffer.concat(frames.map(f=>Buffer.from(f,'base64')))
 const r=spawnSync('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','24','-vcodec','png','-i','pipe:0','-an','-pix_fmt','yuv420p','-c:v','libvpx-vp9','-b:v','0','-crf','22','-threads','2','-g','48','src/route.webm'],{input})
 if(r.status!==0)throw new Error(r.stderr?.toString()||String(r.error))
 console.log('8 s local video',fs.statSync('src/route.webm').size,'bytes')
 }finally{await b.close()}
})()
