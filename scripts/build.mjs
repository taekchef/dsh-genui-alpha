import { notices } from './notices.mjs'
import { build } from 'esbuild'
import { copyFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
await mkdir('lib', {recursive:true})
const [,browser] = await Promise.all([
  build({entryPoints:['src/plugin/index.js'], outfile:'lib/index.js', platform:'node', format:'esm',
    bundle:true, target:'node22', external:['@deepseek-ai/dsh-llm'], loader:{'.md':'text'}}),
  build({entryPoints:['src/client/index.js'], outfile:'lib/client.js', platform:'browser', format:'iife',
    bundle:true, target:'es2022', metafile:true, loader:{'.css':'text'}, minify:true, legalComments:'eof'}),
  copyFile(require.resolve('echarts/dist/echarts.min.js'),'lib/echarts.min.js')
])
await notices(browser.metafile.inputs)
