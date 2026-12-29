// Generate one deterministic, indexed PNG of synthetic scalar measurements.
import {deflateSync, crc32} from 'node:zlib'
const u=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
const chunk=(t,b)=>{const content=Buffer.concat([Buffer.from(t),b]);return Buffer.concat([u(b.length),content,u(crc32(content))])}
const W=460,H=152
const data=Buffer.alloc((W+1)*H)
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const i=x/W,j=y/H
 const square=(a,b,s)=>Math.exp(-((i-a)**2+(j-b)**2/5)*s)
 const water=Math.min(Math.abs(j-(.22+Math.sin(i*6-.4)*.2+.28*i)),Math.abs(i-.41-Math.sin(j*4)*.03)*2)
 const temp= .34+.45*square(.23,.15,28)+.70*square(.79,.71,32)+.25*square(.55,.91,40)-.42*Math.exp(-(water**2)/0.005)+.06*Math.sin(i*21)+.05*Math.cos(j*16)
 data[y*(W+1)+x+1]=Math.round(Math.max(0,Math.min(1,temp))*11)
}
const colors='163f65 1c5a85 307fa6 41a1ba 79c3c9 b1dbcd dfe6b9 f9e7a8 f8cd79 f99c4b ef7036 bd3b26'.replaceAll(' ','')
const header=Buffer.concat([u(W),u(H),Buffer.from([8,3,0,0,0])])
export default Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('PLTE',Buffer.from(colors,'hex')),chunk('IDAT',deflateSync(data)),chunk('IEND',Buffer.alloc(0))]).toString('base64')
