import { notices } from './notices.mjs'
import { build } from 'esbuild'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
await mkdir('lib', {recursive:true})
const web = {
  platform:'browser', format:'iife', bundle:true, target:'es2022', minify:true,
  metafile:true, loader:{'.css':'text'}, legalComments:'eof'
}
const [worker, renderer] = await Promise.all([
  build({...web, entryPoints:['src/live/worker.js'], outfile:'lib/live-worker.mjs',
    format:'esm', conditions:['worker']}),
  build({...web, entryPoints:['src/live/renderer.js'], outfile:'lib/live-renderer.js',
    jsx:'automatic', jsxImportSource:'preact'}),
  copyFile(require.resolve('@jitl/quickjs-wasmfile-release-sync/wasm'), 'lib/live-qjs.wasm'),
  copyFile(require.resolve('echarts/dist/echarts.min.js'),'lib/echarts.min.js')
])
if (Object.keys(worker.metafile.inputs).some(f=>f.endsWith('decode-named-character-reference/index.dom.js'))) {
  throw Error('The Worker must use the DOM-free Markdown decoder')
}
const digest = data => createHash('sha256').update(data).digest('base64')
const files = {}
let total = 0
for (const file of ['worker.mjs','renderer.js','qjs.wasm']) {
  const bytes = await readFile('lib/live-' + file)
  if (file === 'renderer.js' && /<\/script|<!--/i.test(bytes.toString())) throw Error('Unsafe script literal')
  files[file] = {bytes:bytes.length, hash:digest(bytes)}
  total += gzipSync(bytes).length
}
const id = createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0,16)
const manifest = JSON.stringify({id,files})
const define = {__LIVE_MANIFEST__:manifest}
const [,browser] = await Promise.all([
  build({entryPoints:['src/plugin/index.js'], outfile:'lib/index.js', platform:'node', format:'esm', define,
    bundle:true, target:'node22', external:['@deepseek-ai/dsh-llm'], loader:{'.md':'text'}}),
  build({...web,entryPoints:['src/client/index.js'], outfile:'lib/client.js',define}),
  writeFile('lib/live-manifest.json',manifest+'\n')
])
await notices({...browser.metafile.inputs,...worker.metafile.inputs,...renderer.metafile.inputs})
console.log('GenUI Live',id,'gzip bytes',total,'client',gzipSync(await readFile('lib/client.js')).length)
