import {useRef,useState} from 'preact/hooks'
import clip from './route.webm'
import {Switch,Press} from './kit.jsx'

const cues=[[0,'从南门向北走，到小桥前向右转。'],[2,'沿湖岸步道向东，绕开台阶。'],[5,'在岔路口向北转，到达版画馆。']]
const fileText=cues.map(([_,s])=>s).join('\n')
const vtt='WEBVTT\n\n'+cues.map(([t,line],i)=>'00:00:0'+t+'.000 --> 00:00:0'+(cues[i+1]?.[0]||8)+'.000\n'+line).join('\n\n')
const icon=<svg width="28" height="32" viewBox="0 0 28 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">
 <path d="M4 2h12l8 8v20H4ZM16 2v9h8M9 17h10m-10 5h7"/>
</svg>
export default function Resources({go}){
 const [lost,lose]=useState(false),[fail,error]=useState(false),[at,show]=useState(-1)
 const video=useRef()
 const [attach,add]=useState(false),[mode,set]=useState('edit')
 const jump=t=>{
   const v=video.current
   if(!v)return
   v.currentTime=t
   v.play().catch(()=>{if(video.current===v)show(-1)})
 }
 const hidden=lost||fail
 const review=mode!=='edit'
 return <article class="doc resources">
  <h1>资源与授权</h1>
  <p>同一份展馆导览，哪些可以直接看，哪些需要你确认？这里用一段随手册提供的静音短片和一份示例附件演示。</p>
  <h2>导览短片</h2>
  <div class="cliprow">
   <div class="movie">
    {hidden?<div class="unavailable" role="status"><b>{lost?'短片链接已过期':'当前浏览器无法播放短片'}</b><span>仍可阅读路线文字。</span><button class="link" onClick={()=>{lose(false);error(false)}}>{lost?'恢复示例资源':'重试'}</button></div>:
     <video ref={video} controls playsInline preload="auto" aria-label="从南门绕开台阶到版画馆，8 秒静音路线示意" src={'data:video/webm;base64,'+clip}
      onTimeUpdate={e=>show(cues.filter(c=>c[0]<=e.currentTarget.currentTime).length-1)}
      onEnded={()=>show(-1)} onError={()=>error(true)}>
      <track kind="captions" srcLang="zh" label="中文" src={'data:text/vtt;charset=utf-8,'+encodeURIComponent(vtt)}/>
     </video>}
   </div>
   <div class="playtext">
    <b>{hidden?'路线文字':'点一句，从这里播放'}</b>
    {cues.map(([t,line],i)=><button key={i} data-cue={t} disabled={hidden} aria-current={!hidden&&at===i?'step':undefined} onClick={()=>jump(t)}><small>0:0{t}</small><span>{line}</span></button>)}
   </div>
  </div>
  <div class="sample"><Switch label="模拟短片过期" value={lost} onChange={x=>{lose(x);show(-1)}}/></div>
  <p>视频、音频共用浏览器的播放控件，音频可省去画面。可在播放器里打开中文字幕，文字稿始终可读。没有定位授权时，仍可从指定入口看路线。</p>
  <button class="link" onClick={()=>go('venue')}>打开可缩放的展馆示意图 →</button>
  <h2>附件与发送</h2>
  <p>在本地选择一份示例附件，再核对收件人和文字。这里没有连接文件系统或消息服务。</p>
  <section class="sample receipt">
   <div class="recipient"><strong>{review?'核对发送内容':'准备分享'}</strong><span>同行小组 · 示例</span></div>
   <p>南门进，沿湖岸步道到版画馆。步行约 6 分钟。</p>
   {attach?<div class="attachment">{icon}<div><b>导览文字.txt</b><small>纯文本 · {new TextEncoder().encode(fileText).length} 字节</small></div>
    {!review&&<button onClick={()=>add(false)}>移除</button>}</div>:
    !review?<button class="addfile" onClick={()=>add(true)}>＋ 添加示例文字稿</button>:<small>不含附件</small>}
   {attach&&<details><summary>查看附件内容</summary><p>{fileText}</p></details>}
   <div class="outcome" role="status">
    {mode==='review'?'等待确认。此页仅做演示，无法发送。':mode==='denied'?'授权未通过。未发送，已保留原内容。':mode==='unknown'?'未收到发送结果。请先核对记录，避免重复发送。':'只有你正在查看这份草稿。'}
   </div>
   <div class="sendrow">
    {!review?<Press variant="primary" onPress={()=>set('review')}>核对内容</Press>:<>
     <Press onPress={()=>set('edit')}>{mode==='review'?'取消并返回':'返回草稿'}</Press>
     <Press disabled>确认发送</Press>
    </>}
   </div>
  </section>
  {review&&<div class="filters outcomes">{[['review','等待确认'],['denied','模拟拒绝'],['unknown','模拟超时']].map(([key,s])=><button key={key} aria-pressed={mode===key} onClick={()=>set(key)}>{s}</button>)}</div>}
  <p>权限由宿主判断。撤下附件会把它从待确认内容中移除。真实发送需要明确结果，超时不能自动重试。</p>
 </article>
}
