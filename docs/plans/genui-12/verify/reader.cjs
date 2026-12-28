const fs=require('node:fs'),path=require('node:path')
const {marked}=require('marked')
const read=name=>fs.readFileSync(path.resolve(__dirname,name),'utf8')
const data=JSON.parse(read('browser-result.json'))
const receipt=JSON.parse(read('receipts-result.json'))
const escape=str=>str.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const sections=[]
const doc=marked.parse(read('../GenUI-12.md')).replace(/<h2>(.*?)<\/h2>/g,(_,k)=>{
 sections.push(k);return '<h2 id="part'+sections.length+'">'+k+'</h2>'
}).replace(/href="verify\/([\w.-]+)"/g,(_,file)=>{
 const value=Buffer.from(read(file)).toString('base64')
 return 'download="'+file+'" href="data:text/plain;charset=utf-8;base64,'+value+'"'
}).replaceAll('<table>','<div class="table"><table>').replaceAll('</table>','</table></div>')
const p=doc.indexOf('<h2 ')
const page=read('reader.html').replace('<!--INTRO-->',()=>doc.slice(0,p)).replace('<!--REPORT-->',()=>doc.slice(p))
 .replace('<!--NAV-->',()=>sections.map((s,i)=>'<a href="#part'+(i+1)+'">'+escape(s)+'</a>').join(''))
 .replace('/*ROWS*/',()=>JSON.stringify({data,receipt}).replaceAll('<','\\u003c'))
fs.writeFileSync(path.resolve(__dirname,'../GenUI-12.html'),page)
