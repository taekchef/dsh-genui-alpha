// Run from a built source tree with node scripts/live-replay.cjs, or from
// a downloaded kit next to its .tgz. No browser automation dependency.
// All profiles, local model responses and filesystem state are test-only.
const {createServer} = require('node:http')
const {randomUUID} = require('node:crypto')
const {spawn,execFileSync} = require('node:child_process')
const {writeFileSync,readFileSync,mkdirSync,cpSync,mkdtempSync,readdirSync,existsSync} = require('node:fs')
const {join,resolve} = require('node:path')
const {setTimeout:delay} = require('node:timers/promises')
const {tmpdir}=require('node:os')
const manual=require.main===module
// Tests can pause the local model between arbitrary deltas while the page is in use.
const streams=new Map()
const output = mkdtempSync(manual ? join(tmpdir(),'genui-live-') : resolve('.e2e-artifacts-live-'))
const home = join(output,'home'), root=join(home,'.dsh'), work=join(output,'work')
const profile=join(root,'profiles/web')
const disabled=!manual && process.argv.includes('--disabled')
const write=(file,text)=>writeFileSync(file,typeof text==='string'?text:JSON.stringify(text))
for(const path of [work,home,join(root,'storages')])mkdirSync(path,{recursive:true})
const env={PATH:process.env.PATH,HOME:home,DSH_HOME:root,LANG:'zh_CN.UTF-8',NO_PROXY:'127.0.0.1,localhost'}
const archive=manual && readdirSync(__dirname).find(s=>/^changfenhuang-dsh-genui-[\w.-]+\.tgz$/.test(s))
const name='@changfenhuang/dsh-genui'
const installed=join(profile,'node_modules',name)
if(archive) {
  // Let the installed CLI register the plugin in a fresh, disposable profile.
  execFileSync('dsh',['plugin','--profile','web','add','--offline',join(__dirname,archive)],{cwd:work,env,stdio:'inherit'})
} else {
  const bundle=resolve(process.env.GENUI_PACKAGE_DIR || '.')
  const plugin=JSON.parse(readFileSync(join(bundle,'package.json'),'utf8'))
  if(plugin.name!==name || !existsSync(join(bundle,'lib/live-manifest.json')))throw Error('请先在 GenUI 源码目录执行 pnpm build。')
  mkdirSync(installed,{recursive:true})
  for(const path of [...plugin.files,'package.json'])cpSync(join(bundle,path),join(installed,path),{recursive:true})
  write(join(profile,'package.json'),{name:'dsh-profile-web',private:true,
    dependencies:{[name]:plugin.version},
    dsh:{profile:{bundles:['@deepseek-ai/dsh-base','@deepseek-ai/dsh-web-app',name]}}})
  write(join(profile,'cordis.yml'),'[]\n')
}
write(join(profile,'cordis.patch.yml'),[
  {id:'ui-settings-general',name:'@deepseek-ai/dsh-client-ui-settings-general',config:{welcomeNoticeVersion:'2026-09-28.1'}},
  {id:'genui', name,config:disabled?{}:{liveRead:true,liveWrite:true,liveShare:true,
    liveReference:process.argv.includes('--stream'),liveBatch:process.argv.includes('--batch')}}
])
const id=randomUUID(),now=new Date().toISOString()
write(join(root,'storages/workspace.json'),{unit:{name:'workspace',version:2},
  global:{initialized:true,workspaceIds:[id],archivedSessionIds:[]},
  tables:{workspaces:{[id]:{path:work,title:'GenUI',sessionIds:[],createdAt:now,updatedAt:now}}}})
const read=path=>readFileSync(join(installed,path),'utf8')
const purchase='240 人参加，每包 25 份，留多少备用比较合适？'
const follow='就按我刚才选的比例，每包 25 份呢？'
const commute='早上七点到八点四十出发，坐公交还是地铁？'
const detour='起点和终点相距 40 米，绕到中点以南 15 米处要多走多少？'
const sunset='18:20 日落，太阳每 5 分钟下降 1°，塔尖仰角 4°。想拍到太阳落在塔尖，几点到现场？'
const mixed='把两种格式和普通代码放在一起。'
const revoke='检查本次选择。'
const confirm='再看一次。'
const fence=(kind,body)=>'```'+kind+'\n'+body+'\n```'
const switcher=[
  '@js','const [yes, set] = useState(true)','const [show, toggle]=useState(true)','@end','',
  '<Disclosure label="显示预约" open={show} onChange={toggle}>',
  '  <Switch label="保留座位" value={yes} onChange={set} share="预约" />',
  '</Disclosure>'
].join('\n')
const replies={
  [mixed]:['普通代码、内联视图和本地操作。',fence('js','const answer = 42'),
    fence('dsh-ui','<button style="width:100%;height:48px" onclick="ui.context({legacy:123})">旧视图</button>'),
    fence('dsh-live v2','<Text>未知版本</Text>'),fence('genui','<Text>未指定版本</Text>'),
    fence('genui v1',switcher)].join('\n\n'),
  [revoke]:'本次检查完毕。',[confirm]:'再次检查完毕。',
  '只需要一句话。':'这是普通文字。',
  [purchase]:read('examples/live/采购.md'),
  [follow]:null,
  [commute]:read('examples/live/通勤.md'),
  [detour]:read('examples/live/绕行.md'),
  [sunset]:read('examples/live/日落.md'),
  '山径':read('examples/live/山径.md'),
  '布光':read('examples/live/布光.md'),
  '烤箱':read('examples/live/烤箱.md'),
  '便当':read('examples/live/便当.md'),
  '草坪':read('examples/live/草坪.md'),
  '课程':read('examples/live/课程.md')
}

const commands={采购:purchase,通勤:commute,绕行:detour,日落:sunset,课程:'课程',山径:'山径',布光:'布光',烤箱:'烤箱',草坪:'草坪',追问:follow}
const usage='本地回放已就绪。请单独发送「采购」「通勤」「绕行」「日落」「山径」「布光」「烤箱」「草坪」或「课程」。在采购题中调整备用比例，确认附带后发送「追问」。'
const requests=[]
const gate=Promise.withResolvers()
let done=false
function followUp(snapshots) {
  const percent=snapshots.find(s=>s?.status==='current')?.views?.find(v=>v?.state?.备用百分比!=null)?.state?.备用百分比
  if(!Number.isFinite(percent))return '这条消息没有附带备用比例。请调整滑杆，点「随下条消息附带」，再发「追问」。'
  const need=Math.ceil(240*(100+percent)/100)
  const packs=Math.ceil(need/25)
  return '按刚才附带的 '+percent+'% 备用比例，至少需要 '+need+' 份。每包 25 份，买 **'+packs+' 包**，共 '+(packs*25)+' 份。'
}
async function respond(req,res){
  if(!req.url.startsWith('/v1/messages')||req.method!=='POST'){res.writeHead(404);res.end();return}
  const chunks=[]
  let bytes=0
  for await(const c of req){
    if((bytes+=c.length)>8*1024*1024){res.writeHead(413);res.end();return}
    chunks.push(c)
  }
  const data=JSON.parse(Buffer.concat(chunks))
  // DSH can append context blocks after the actual input. Only inspect
  // the latest turn, so an unknown command cannot replay a previous one.
  const turn=data.messages.slice(data.messages.findLastIndex(m=>m.role==='assistant')+1)
  const parts=turn.filter(m=>m.role==='user').flatMap(m=>Array.isArray(m.content)?
    m.content.map(b=>b.text).filter(s=>typeof s==='string'):[m.content]).filter(s=>typeof s==='string')
  const last=parts.findLastIndex(s=>Object.hasOwn(replies,s.trim()) || manual && Object.hasOwn(commands,s.trim()))
  const raw=parts[last]?.trim()
  const prompt=manual && Object.hasOwn(commands,raw) ? commands[raw] : raw
  const snapshots=parts.slice(last+1).filter(p=>p.startsWith('[GENUI_SNAPSHOT] ')).map(p=>JSON.parse(p.slice('[GENUI_SNAPSHOT] '.length)))
  const text=prompt===follow ? followUp(snapshots) : Object.hasOwn(replies,prompt) ? replies[prompt] :
    manual ? (parts[0]?.startsWith('Generate the session title') ? '本地回放' : usage) : '本地测试'
  const guide=/(?:genui|dsh-live) v1/.test(JSON.stringify(data.system))
  if(!manual && Object.hasOwn(replies,prompt))requests.push({prompt,snapshots,guide,reference:parts.some(t=>t.includes('genui-reference'))})
  const message={type:'message',role:'assistant',id:'msg_'+randomUUID(),model:data.model,content:[],stop_reason:null,
    stop_sequence:null,usage:{input_tokens:20,output_tokens:0}}
  if(!data.stream){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({...message,content:[{type:'text',text}],stop_reason:'end_turn'}));return}
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache'})
  const event=(type,fields={})=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...fields})+'\n\n')
  const emit=text=>event('content_block_delta',{index:0,delta:{type:'text_delta',text}})
  event('message_start',{message})
  event('content_block_start',{index:0,content_block:{type:'text',text:''}})
  if(!manual && streams.has(prompt)){
    await streams.get(prompt)(text,emit)
  }else if(prompt===purchase){
    const at=text.indexOf('/>\n\n')+4
    emit(text.slice(0,at))
    await (manual ? delay(4500) : gate.promise)
    const tail=text.slice(at)
    const fence=tail.lastIndexOf('```')
    for(const s of tail.slice(0,fence).match(/[\s\S]{1,27}/gu)){emit(s);await delay(80)}
    for(const s of tail.slice(fence)){emit(s);await delay(110)}
    done=true
  }else emit(text)
  event('content_block_stop',{index:0})
  event('message_delta',{delta:{stop_reason:'end_turn',stop_sequence:null},usage:{output_tokens:20}})
  event('message_stop')
  res.end()
}
const mock=createServer((req,res)=>respond(req,res).catch(()=>{
  if(!res.headersSent)res.writeHead(400)
  res.end()
}))
const listen=s=>new Promise((resolve,reject)=>{
  s.once('error',reject)
  s.listen(0,'127.0.0.1',()=>resolve(s.address().port))
})
const clean=text=>String(text).replace(/token=[^\s"'&]+/g,'token=…')
let server,logs=''
async function start(){
  const port=await listen(mock)
  const probe=createServer(),webPort=await listen(probe)
  await new Promise(resolve=>probe.close(resolve))
  const hostEnv={...env,DEEPSEEK_API_KEY:'unused-local-fixture',DEEPSEEK_BASE_URL:'http://127.0.0.1:'+port}
  server=spawn('dsh',['web','--no-open','--port',String(webPort),'--host','127.0.0.1'],{cwd:work,env:hostEnv,stdio:['ignore','pipe','pipe']})
  let error
  server.on('error',e=>{error=e})
  const log=data=>{logs=(logs+data.toString()).slice(-8192)}
  server.stdout.on('data',log)
  server.stderr.on('data',log)
  for(let i=0;i<180;i++){
    const url=logs.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[a-zA-Z0-9_-]+/)?.[0]
    if(url)return url
    if(error)throw error
    if(server.exitCode!==null)break
    await delay(100)
  }
  throw Error('DSH 启动失败。'+clean(logs).slice(-1200))
}
function stop(){
  gate.resolve()
  if(server?.exitCode===null)server.kill('SIGTERM')
  mock.closeAllConnections()
  mock.close()
}
if(manual){
  process.once('SIGINT',stop)
  process.once('SIGTERM',stop)
  start().then(url=>{
    server.once('exit',stop)
    console.log('\n'+usage+'\n本机专用地址，请勿转发。按 Ctrl+C 结束。\n'+url+'\n临时目录 '+output)
  }).catch(e=>{stop();console.error(clean(e.message));process.exitCode=1})
}
module.exports={start,stop,output,disabled,requests,streams,gate,clean,write,done:()=>done,
  replies,purchase,follow,commute,detour,sunset,mixed,revoke,confirm}
