import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core'
import variant from '@jitl/quickjs-wasmfile-release-sync'
import { compile } from '../src/live/compiler.js'
import { specs, tags } from '../src/live/catalog.js'
import {svgTags} from '../src/live/svg.js'
import { fences } from '../src/client/markdown.js'
import { createRuntime } from '../src/live/runtime.js'
import { validateTree } from '../src/live/validate.js'

// A tiny recorder in the guest VM isolates the language from reconciler/DOM
// behavior. Never run answer code with Node's Function, eval or vm module.
const vm = await newQuickJSWASMModuleFromVariant(variant)
function record(source, capture='') {
  const deadline = performance.now()+500
  const run = 'const h=(tag,p,...k)=>typeof tag==="function"?tag({...p,children:k}):{tag,p,k};\n'
  return vm.evalCode(run+capture+'('+compile(source).code+')()', {
    memoryLimitBytes:16*1024*1024, shouldInterrupt:()=>performance.now()>deadline
  })
}

test('emphasis can touch MDX expressions and components without whitespace',()=>{
  const text='共**{2}**件，单价**<Value>{3}</Value>**元，合计**{2*3} 元**。'
  const items=record(text)[0].k
  assert.deepEqual(items.map(x=>x.tag??x),['共','Bold','件，单价','Bold','元，合计','Bold','。'])
  assert.equal(items[1].k[0],2)
  assert.equal(items[3].k[0].tag,'Value')
  assert.deepEqual(items[5].k,[6,' 元'])
  assert.equal(record('`**{2}**`')[0].k[0].k[0],'**{2}**')
})

test('standalone XML comments between SVG layers preserve stream checkpoints and source locations',()=>{
  const first='<Scene alt="两个圆" viewBox="0 0 50 50">\n  <!-- 左图 📐 -->\t\n'+
    '  <g>\n    <circle cx="8" cy="10" r="4"/>\n  </g>\n'
  const both=first+'  <text x="8" y="24">左</text>\n  <!-- 右图 {ignored} <script/> -->\n'+
    '  <g>\n    <circle cx="30" cy="10" r="4"/>\n  </g>\n'
  const source=both+'</Scene>'
  const early=compile(first,'open')
  assert.equal(early.length,first.length)
  assert.equal(compile(first+'  <!-- 未完成','open').length,first.length)
  const next=compile(both,'open',early.length)
  assert.equal(next.length,both.length)
  assert.deepEqual(next.sites.slice(0,early.sites.length),early.sites)
  assert.deepEqual(compile(source.replaceAll('\n','\r\n')).sites.slice(0,-1),next.sites)
  const [scene]=record(source)
  assert.deepEqual(scene.k.map(n=>n.tag),['Group','Label','Group'])
  assert.equal(scene.k[2].p.__liveSite,source.lastIndexOf('<g>'))
  assert.throws(()=>compile('<!-- 标注 -->\n<script/>'),{code:'NAME',line:2,column:1})
  for(const raw of ['<!-- 未完成','<!-- 内部 -- 断开 -->','<!-- 多\n行 -->','<!-- 图 --> <Text>额外内容</Text>']){
    assert.throws(()=>compile(raw+'\n<Text>正文</Text>'),{code:'SYNTAX'})
  }
})

test('XML comment syntax stays literal inside JS, expressions, attributes and Markdown code',()=>{
  const literal='前\n<!-- 字面量 -->\n后'
  assert.equal(record('@js\nconst v=`'+literal+'`\n@end\n<Text>{v}</Text>')[0].k[0],literal)
  assert.equal(record('答 {`'+literal+'`}。')[0].k[1],literal)
  assert.equal(record('<Scene alt="'+literal+'" viewBox="0 0 10 10"/>')[0].p.alt,literal)
  assert.equal(record('```xml\n'+literal+'\n```')[0].k[0],literal)
  assert.equal(record('`'+literal+'`')[0].k[0].k[0],literal)
})

test('JS delimiter requires a complete program, including templates, block comments and JSX',()=>{
  const body=[
    '', '@js  ', 'const label = ' + '\x60示例', '@end', '字面量\x60',
    '/*', '@end', '*/',
    'const h = 7',
    'function Pair({h,children}) {',
    '  return <><Value>{h}</Value><Text>{children}</Text></>',
    '}', '@end\t', '', '<Pair h={h}>{label}</Pair>'
  ].join('\n')
  const [result]=record(body)
  assert.equal(result.tag,'Fragment')
  assert.equal(result.k[0].k[0],7)
  assert.equal(result.k[1].k[0][0],'示例\n@end\n字面量')
  assert.equal(result.p.__liveSite,body.indexOf('<>'))
  assert.equal(compile(body,'open'),null)
  assert.throws(()=>compile('@js\n/*\n'+'@end\n'.repeat(33)+'*/\n@end\nOK'),{code:'BUDGET'})
  assert.throws(()=>compile('@js\nconst y=1\n@end'),{code:'SYNTAX'})
  assert.throws(()=>compile('字'.repeat(180000)),{code:'BUDGET'})
})

test('each UTF-16 split preserves validated identities, handles CRLF and never executes a partial program',()=>{
  const prelude='@js\r\nconst label="读数📊"\r\nconst n=2\r\n@end\r\n'
  const first=prelude+'<Text>{label}</Text>  \r\n \r\n'
  const second=first+'<Row>\r\n  <Text>次</Text>\r\n  <Value>{n}</Value>\r\n</Row>\r\n\r\n'
  const full=second+'当前 **{n} 次**。'
  const final=compile(full)
  const boundaries=[first.indexOf('  \r\n')+4,first.length,second.indexOf('</Row>')+'</Row>\r\n'.length,second.length]
  for (let i=0;i<=full.length;i++) {
    const partial=compile(full.slice(0,i),'open')
    const end=boundaries.findLast(n=>n<=i)
    if (!end) assert.equal(partial,null)
    else {
      assert.equal(partial.length,end)
      assert.deepEqual(partial.sites,final.sites.slice(0,partial.sites.length))
      assert.equal(partial.code,compile(full.slice(0,partial.length)).code)
    }
  }
  assert.equal(compile(first+'<Row>','open',first.length),null)
  assert.equal(compile(second,'open',first.length).length,second.length)
  assert.equal(compile(second,'closed',second.length).length,second.length)
  assert.equal(final.length,full.length)
  assert.equal(final.code,compile(full.replaceAll('\r\n','\n')).code)
  assert.equal(final.code,compile(full.replaceAll('\r\n','\r')).code)
  assert.equal(compile(full,'stopped'),null)
  assert.equal(record(full)[1].k.length,2)
})

test('stream hints are not permission to run arbitrary JSX or unfinished Markdown',()=>{
  for (const source of [
    '普通文本\n\n', '{3}\n\n', '<Text/>', '前文 <Text/>\n\n',
    '> <Text/>\n\n', '- <Text/>\n\n', '<Theme>\n<Text>\n\n',
    '~~~jsx\n<Text/>\n\n', '> ~~~jsx\n> <Text/>\n\n<Text/>\n\n',
    '<Text>{1+2</Text>\n\n', '@js\nconst s="\n<Text/>\n\n'
  ]) assert.equal(compile(source,'open'),null,source)
  const first='<Text>先显示</Text>\n\n'
  for (const tail of ['<Row>\n<Text/>\n\n', '<Unknown/>\n\n','<Text bad />\n\n']) {
    assert.deepEqual(compile(first+tail,'open'),compile(first))
    assert.throws(()=>compile(first+tail),SyntaxError)
  }
  assert.equal(compile('~~~js\nfoo\n~~~\n\n'+first,'open').sites.length,2)
  const ref='[a][b]\n\n'+first
  assert.deepEqual(compile(ref+'[b]: https://example.invalid').sites.slice(0,2),compile(ref,'open').sites)
})

test('only appendable MDX layouts may be pending at a verified child boundary',()=>{
  const child='<Switch label="开关" value={true} onChange={()=>{}}/>\n'
  for (const tag of ['Stack','Theme','Box','Surface','Fragment','']) {
    const prefix='<'+tag+'>\n'+child
    const ready=compile(prefix,'open')
    assert.equal(ready.length,prefix.length)
    assert.equal(ready.code,compile(prefix+'</'+tag+'>').code)
    assert.throws(()=>compile(prefix),{code:'SYNTAX'})
  }
  for (const start of [
    '<Row>', '<Grid>', '<Split>', '<Viewport>', '<Scene>', '<Plot>', '<Local>', '<Text>',
    '<Box drag="x" dropGroup="g">', '<Surface {...p}>', '<Stack bad>', '<Box>\n</Theme>',
    '{/*','{rows.map(x=>(', '{\x60', '<Box pad={', '~~~jsx', '> <Theme>', '- <Box>'
  ]) assert.equal(compile('<Stack>\n'+start+'\n'+child+'\n','open'),null,start)
  // The last line could be an underline, changing the parent of this Text.
  const title='<Stack>\n<Text>名称</Text>\n'
  assert.equal(compile(title,'open'),null)
  assert.equal(compile(title+'\n','open').sites[0].name,'Text')
  assert.equal(compile(title+'---\n</Stack>').sites[1].name,'Heading')
  const burst='<Stack>\n'+child
  const scene='<Scene alt="点" box={[0,0,10,10]}>\n<g>\n'+'<Circle at={[1,2]} r={1}/>\n'.repeat(10)
  assert.equal(compile(burst+scene,'open').length,burst.length)
  assert.equal(compile(burst+scene,'open',burst.length),null)
  assert.equal(compile(burst+scene+'</g>\n','open').sites.at(-1).name,'Group')
  assert.equal(compile(burst+scene+'</g>\n</Scene>\n','open').sites.at(-1).name,'Scene')
})

test('rows and grids only grow when the current items establish a stable layout',()=>{
  const button='<Press onPress={()=>{}}>确认</Press>\n'
  const slider='<Slider label="数量" value={2} onChange={()=>{}}/>\n'
  const metric='<Stack><Text>读数</Text><Value>{2}</Value></Stack>\n'
  for(const [layout,child,ready] of [
    ['Row',button,true], ['Row align="center"',button,false], ['Row wrap={false}',button,false],
    ['Row distribute="equal"',button,false], ['Row justify="between"',button,false],
    ['Row align="start"',slider,false], ['Row',button.replace('<Press','<Press layout={{grow:1}}'),false],
    ['Row align="start"','<Switch label="同步" value={true} onChange={()=>{}}/>\n',true],
    ['Grid',slider,false], ['Grid min={120}',slider,false], ['Grid columns={2}',slider,true],
    ['Grid columns={2}',button,false], ['Grid columns={2} min={110}',button,true],
    ['Grid columns={1+1}',slider,false], ['Grid columns={2} min={0}',slider,false],
    ['Grid columns={2}',metric,false], ['Grid columns={2} min={110}',metric,false],
    ['Grid columns={2}','<Theme>\n<Surface>\n'+metric,false]
  ]){
    const source='<'+layout+'>\n'+child
    const partial=compile(source,'open')
    assert.equal(!!partial,ready,source)
    if(ready)assert.equal(partial.code,compile(source+'</'+layout.split(' ')[0]+'>').code)
  }
})

test('only complete drawing layers extend an open Scene and its viewport',()=>{
  const start='<Viewport pan zoom>\n<Scene viewBox="0 0 100 100" alt="散点">\n'
  const line='  {[1,2].map(x=><g key={x}>\n    <circle cx={x} cy="6" r="3"/>\n'
  const layer=start+line+'  </g>)}\n'
  assert.equal(compile(start+line,'open'),null)
  assert.equal(compile(layer,'open').code,compile(layer+'</Scene>\n</Viewport>').code)
  assert.equal(compile(layer+'<g>\n<circle r="2"/>\n</Group>\n','open').length,layer.length)
  assert.throws(()=>compile(layer),{code:'SYNTAX'})
})

test('Markdown is lowered to document nodes and expression results are not parsed a second time',()=>{
  const body=[
    '## 读数', '', '1. **加粗** 和 *强调*', '2. \x60{1+1}\x60', '',
    '> [说明](https://example.invalid)\\', '> 第二行', '',
    '---', '', '~~~js', 'throw "never"', '~~~', '', '{"<Text>文字</Text>"}'
  ].join('\n')
  const tree=record(body)
  assert.deepEqual(tree.map(n=>n.tag ?? n),['Heading','List','Quote','Rule','CodeBlock','<Text>文字</Text>'])
  assert.equal(tree[0].p.level,2)
  assert.equal(tree[1].p.ordered,true)
  assert.deepEqual(tree[4].k,['throw "never"'])
  const names=compile(body).sites.map(s=>s.name)
  for (const name of ['Item','Paragraph','Bold','Emphasis','Code','Break']) assert.ok(names.includes(name))
  assert.match(JSON.stringify(tree[2]),/example\.invalid/)
  assert.equal(record('<Value>{null}</Value>')[0].k[0],null)
})

test('literal and computed props preserve types; spreads reject duplicates, accessors and dynamic sharing',()=>{
  const body=[
    '@js','const p={tone:"muted"}',
    'function Local({label}) {return <Text {...p} weight="bold">{label}</Text>}',
    '@end','<Local label="A &amp; B"/>','','<Text {...p} size={12}>数字</Text>'
  ].join('\n')
  const [inner,outer]=record(body)
  assert.deepEqual(inner.k,['A & B'])
  assert.equal(inner.p.tone,'muted')
  assert.equal(outer.p.size,12)
  for (const attrs of ['{...{share:"字段"}}','tone="body" {...{tone:"accent"}}',
    '{...{get tone(){throw "read"}}}','{...null}','{...{["__liveSite"]:1}}']) {
    assert.throws(()=>record('<Text '+attrs+'/>'),/PROP/)
  }
  const slider='<Slider label="值" value={1} onChange={()=>{}} share="值_1" />'
  assert.deepEqual(compile(slider).shares,[{name:'值_1',tag:'Slider',start:0,end:slider.length}])
  for (const v of ['{"字段"}','{name}','"constructor"','"a b"','"!"','""']) {
    assert.throws(()=>compile(slider.replace('"值_1"',v)),{code:'SHARE'})
  }
  assert.throws(()=>compile(slider+'\n\n'+slider),{code:'SHARE'})
})

test('useDrag sites remain stable through a typed point and a spread on a Scene handle',()=>{
  const source=[
    '@js','const p=[8,3]','const drag=useDrag(p,{label:"端点",onCommit:()=>{}})','@end',
    '<Scene box={[0,0,20,20]} alt="线段">',
    '  <Line a={[0,0]} b={drag.point}/>',
    '  <Circle at={drag.point} r={1} {...drag.bind}/>',
    '</Scene>','','确认后计算。'
  ].join('\n')
  const capture='const useDrag=(point,opts,site)=>({point,bind:{binding:[opts.label,site]}});\n'
  for (const tag of ['Circle','Dot']) {
    const body=source.replace('Circle',tag)
    const prefix=compile(body,'open')
    const [scene]=record(body,capture)
    assert.deepEqual(record(body.slice(0,prefix.length),capture),[scene])
    const [line,handle]=scene.k
    assert.equal(handle.tag,tag)
    assert.deepEqual(line.p.b,handle.p.at)
    assert.deepEqual(handle.p.binding,['端点',body.indexOf('useDrag')])
    assert.throws(()=>compile(body.replace('{...drag.bind}','binding={drag.bind}')),{code:'PROP'})
  }
  assert.throws(()=>compile(source.replace('=useDrag','=true && useDrag')),{code:'HOOK'})
  assert.throws(()=>compile(source.replace('const drag','const useDrag=1; const drag')),{code:'NAME'})
})

test('invalid syntax and reserved bindings produce source locations without leaking source text',()=>{
  const cases = {
    NAME:['<div/>','<Unknown/>','<A.B/>','<Paragraph/>',
      '@js\nconst {Text}=x\n@end\n显示','@js\nfunction F(useInspect){}\n@end\n显示',
      '@js\nlet __liveH=0\n@end\n显示'],
    PROP:['<svg/>','<Text style=""/>','<Text tone="body" tone="muted"/>','<Field/>',
      '@js\nconst f=()=> <Text color="red"/>\n@end\n显示'],
    CHILD:['<Grid><Circle at={[1,2]} r={2}/></Grid>', '<Plot values={[1]}><Text/></Plot>',
      '<LineMark/>','<Press><Press/></Press>', '<Heading><Slider label="x" value={1} onChange={x=>x}/></Heading>'],
    SYNTAX:['<Row>', '{await Promise.resolve(1)}', '{import("package")}', '![alt](image)',
      '@js\nreturn 2\n@end\n显示','@js\nimport x from "lib"\n@end\n显示'],
    HOOK:['{useState(1)}', '@js\nif (true) {const a=useState(0)}\n@end\n显示',
      '@js\nconst xs=[1].map(n=>{ const a=useState(n);return a })\n@end\n显示']
  }
  for (const [code,inputs] of Object.entries(cases)) {
    for (const source of inputs) assert.throws(()=>compile(source),{code},source)
  }
  assert.throws(()=>compile('正文📊\r\n\r\n<Text privateLabel="保密数据" />'),err=>
    err.line===3 && err.column===7 && err.code==='PROP' && !err.message.includes('保密数据'))
})

test('Field only donates its label to a single explicit input, without masking malformed controls',()=>{
  const slider='<Slider value={2} onChange={()=>{}} share="数量"/>'
  const wrap=child=>'<Field label="数量">'+child+'</Field>'
  const {shares,sites}=compile(wrap(slider))
  assert.deepEqual(sites.map(s=>s.name),['Slider'])
  assert.equal(shares[0].start,wrap(slider).indexOf('<Slider'))
  assert.throws(()=>compile(wrap(slider+slider)),/分别写 label/)
  assert.throws(()=>compile(wrap(slider.replace('value=', 'label="重复" value='))),{code:'PROP'})
  assert.throws(()=>compile(wrap('<Slider value={2}/>')),/onChange/)
  assert.throws(()=>compile(wrap('<Text>名字</Text>')),{code:'CHILD'})
  assert.throws(()=>compile(wrap(slider).replace('<Field ','<Field disabled ')))
  assert.throws(()=>compile(slider),/label/)
})

test('inline emphasis becomes Markdown in both syntaxes, never an HTML element',()=>{
  for(const body of ['<Text><strong>甲</strong><em>乙</em></Text>',
    '@js\nfunction LineItem(){return <Text><strong>甲</strong><em>乙</em></Text>}\n@end\n<LineItem/>']){
    assert.deepEqual(record(body)[0].k.map(n=>n.tag),['Bold','Emphasis'])
  }
  for (const body of ['<strong style="color:red">甲</strong>', '<em {...attrs}>乙</em>'])
    assert.throws(()=>compile(body),{code:'PROP'})
  assert.throws(()=>compile('<div>甲</div>'),{code:'NAME'})
})

test('all public tags share one catalog; missing required names and forbidden children are checked',()=>{
  assert.equal(new Set(tags).size,tags.length)
  for(const name of [...Object.keys(specs),...Object.values(svgTags)])assert.ok(tags.includes(name),name)
  for (const tag of ['MarkdownTable','MarkdownRow','MarkdownCell','Formula'])
    assert.throws(()=>compile('<'+tag+'/>'),{code:'NAME'})
  for (const [name,spec] of Object.entries(specs)) {
    const required=Object.keys(spec.props).filter(k=>spec.props[k].endsWith('!'))
    const fields=required.map(k=>k+'={x}').join(' ')
    const tag='<'+name+' '+fields+'/>'
    const scoped=t=>spec.result==='textRun'?'<text>'+t+'</text>':
      name==='Stop'?'<defs><linearGradient id="a">'+t+'</linearGradient></defs>':
      spec.result==='definition'?'<defs>'+t+'</defs>':t
    const wrap=t=>spec.family==='scene'?'<Scene box={box} alt="示意图">'+scoped(t)+'</Scene>':
      spec.family==='plot'?'<Plot values={values}>'+t+'</Plot>':t
    assert.ok(compile(wrap(tag)).sites.some(s=>s.name===name))
    for (const key of required) {
      assert.throws(()=>compile(wrap(tag.replace(key+'={x}',''))),{code:'PROP'},name+'.'+key)
    }
    if (spec.children==='none') assert.throws(()=>compile(wrap('<'+name+' '+fields+'>子项</'+name+'>')),{code:'CHILD'})
  }
})

// Use the shipped examples on every run. The same check can replay a private
// or newly authored answer corpus without adding it to the product bundle.
test('example answers produce valid frames as blocks arrive, then close without reinterpreting earlier content',async()=>{
  const dir=process.env.GENUI_LIVE_EXAMPLES_DIR ?? fileURLToPath(new URL('../examples/live/',import.meta.url))
  const files=(await readdir(dir)).filter(f=>f.endsWith('.md'))
  const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))
  assert.ok(files.length)
  for (const file of files) {
    const parts=fences(await readFile(join(dir,file),'utf8')).filter(f=>f.live)
    assert.ok(parts.length,file)
    for (const {closed,body} of parts) {
      assert.ok(closed,file)
      const messages=[]
      const app=await createRuntime(wasm,m=>messages.push(m))
      let sourceRev=0
      function append(text,phase) {
        app.receive({type:'source',body:text,phase,sourceRev:++sourceRev})
        const fault=messages.find(m=>m.type==='fault')
        assert.equal(fault,undefined,file+' '+(fault?.message ?? ''))
        const frame=messages.find(m=>m.type==='frame')?.frame
        if (phase==='closed') assert.ok(frame,file)
        if (frame) {
          assert.equal(frame.sourceRev,sourceRev,file)
          validateTree(frame.tree)
          app.receive({type:'ack',frameRev:frame.frameRev})
        }
        messages.length=0
      }
      try {
        for (const m of body.matchAll(/\n[ \t]*\n/g)) append(body.slice(0,m.index+m[0].length),'open')
        append(body,'closed')
      } finally { app.dispose() }
    }
  }
})
