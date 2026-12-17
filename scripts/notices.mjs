import { readFile, writeFile, readdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
export async function notices(inputs) {
  const dirs = new Set()
  for (const path of Object.keys(inputs)) {
    if (!path.includes('node_modules/')) continue
    const prefix = path.slice(0, path.lastIndexOf('node_modules/') + 13)
    const name = path.slice(prefix.length).match(/^(?:@[^/]+\/)?[^/]+/)[0]
    dirs.add(prefix + name)
  }
  const charts = dirname(require.resolve('echarts/package.json'))
  dirs.add(charts)
  const local = createRequire(join(charts, 'package.json'))
  for (const name of ['zrender','tslib']) dirs.add(dirname(local.resolve(name === 'tslib' ? name : name + '/package.json')))
  const parts = []
  for (const dir of [...dirs].sort()) {
    const {name, version} = JSON.parse(await readFile(join(dir,'package.json'),'utf8'))
    const licenses = (await readdir(dir)).filter(f=>/^(NOTICE|LICENSE|COPYING)(\..+)?$/i.test(f))
    if (dir === charts) licenses.push('licenses/LICENSE-d3')
    if (!licenses.length) throw Error('Missing license for ' + name)
    parts.push(name + ' ' + version)
    for (const file of licenses) parts.push(await readFile(join(dir,file),'utf8'))
  }
  await writeFile('lib/NOTICE.txt', parts.join('\n\n'))
}
