// Produce an offline inspectable page with the exact browser renderer. No
// server, agent, copied credentials or external assets are included.
import { readFile, writeFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { build } from 'esbuild'
import { fences } from '../src/client/markdown.js'

const [target, ...files] = process.argv.slice(2)
const cases = []
if (!target || !files.length) throw Error('Usage: pnpm preview output.html answer.md [answer.md …]')
for (const file of files) {
  const markdown = await readFile(file,'utf8')
  const views = fences(markdown).filter(x=>x.closed && x.lang === 'dsh-ui').map(x=>x.html)
  if (!views.length) throw Error('No complete dsh-ui fence in ' + file)
  const name = markdown.match(/^# (.+)$/m)?.[1] || basename(file,'.md')
  const question = markdown.match(/^> (.+)$/m)?.[1]
  cases.push({name, question, views})
}
const charts = cases.some(c=>c.views.some(html=>/\becharts\s*\./.test(html))) ?
  await readFile('node_modules/echarts/dist/echarts.min.js','utf8') : ''
const bundle = await build({entryPoints:['scripts/preview-ui.js'],bundle:true,format:'iife',write:false,
  minify:true,loader:{'.css':'text'},define:{VIEWS:JSON.stringify(cases),CHARTS:JSON.stringify(charts)}})
const code = bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
await writeFile(resolve(target),`<!doctype html><html lang="zh"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>dshGenUI · 交互样本</title>
<style>
:root{font:15px/1.6 system-ui,sans-serif;--dsw-alias-bg-base:#fff;--dsw-alias-label-primary:#0f1115;--dsw-alias-border-l2:#0000001a;color-scheme:light}
:root.dark{--dsw-alias-bg-base:#1c1d20;--dsw-alias-label-primary:#f2f3f5;--dsw-alias-border-l2:#ffffff28;color-scheme:dark}
body{background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);margin:0}
main,header,footer,#question{width:min(calc(100% - 32px),750px);margin:32px auto}
header,nav{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
header{justify-content:space-between;border-bottom:1px solid var(--dsw-alias-border-l2);padding-bottom:16px}
b{font-size:17px;letter-spacing:-.04em}
button,select{border:1px solid var(--dsw-alias-border-l2);padding:7px 10px;border-radius:9px;color:inherit;background:var(--dsw-alias-bg-base);max-width:100%;font:inherit;cursor:pointer}
main.narrow,#question.narrow{max-width:350px}#question{font-size:14px;margin-bottom:18px}#question p{max-width:88%;width:fit-content;margin-left:auto;border-radius:18px 18px 4px 18px;padding:11px 16px;background:color-mix(in srgb,#5488dc 10%,var(--dsw-alias-bg-base))}section+section{margin-top:20px}
footer{border-top:1px solid var(--dsw-alias-border-l2);padding-top:14px;font-size:13px;color:color-mix(in srgb,currentColor 70%,var(--dsw-alias-bg-base))}
pre{overflow-wrap:anywhere;white-space:pre-wrap}
</style>
<header><b>dshGenUI <span style="font-weight:400">/ 2.0 α</span></b><nav>
<select aria-label="样本"></select><button id="width">窄屏</button><button id="mode">深色</button><button id="reset">重置</button>
</nav></header><div id="question"><p></p></div><main></main><footer>本地预览 · 操作不会发送给模型。下方显示界面为下一条消息声明的内容。<pre></pre></footer>
<script>${code}</script></html>`)
