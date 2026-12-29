import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { assistantFences, completeFence, fences } from '../src/client/markdown.js'
import { isolatedDocument } from '../src/client/document.js'

test('partial HTML stays inert until a matching closing fence, respecting Markdown ordinals',()=>{
  const body = '```js\n42\n```\n\n> ~~~dsh-ui\n> <b>text</b>\n> ~~~\n\n````dsh-ui\n<script>alert(1)</script>\n```'
  const parsed = fences(body)
  assert.deepEqual(parsed.map(f=>[f.lang,f.closed]),[['js',true],['dsh-ui',true],['dsh-ui',false]])
  assert.equal(fences(body+'`').at(-1).closed,true)
  assert.equal(parsed[1].html,'<b>text</b>')
  const blocks=[{kind:'reasoning',text:body},{kind:'text',text:body}]
  assert.equal(assistantFences({kind:'assistant-step',data:{blocks}}).length,3)
  assert.deepEqual(assistantFences({kind:'user',data:{blocks}}),[])
})
test('HTML cannot close the outer document script or gain same-origin access',()=>{
  const html = '</script><iframe src="https://example.invalid"></iframe><script>top.x=1</script>'
  const doc=isolatedDocument({html,css:'',channel:'id',theme:{dark:true,vars:{}},limit:8192})
  assert.equal(doc.match(/<\/script>/gi).length,1)
  assert.equal(doc.includes('<iframe src='),false)
  assert.ok(doc.includes("frame-src about:") && doc.includes("connect-src 'none'"))
  assert.ok(!doc.includes('allow-same-origin'))
})

test('code-only messages stay with DSH and a later view keeps the original block index',()=>{
  const code={kind:'text',text:'```js\nconst ordinary = 42\n```'}
  const assistant=(...blocks)=>({kind:'assistant-step',data:{blocks}})
  assert.deepEqual(assistantFences(assistant(code)), [])
  const view={kind:'text',text:'```dsh-ui\n<p>Ready</p>\n```'}
  assert.deepEqual(assistantFences(assistant(code,view)).map(f=>f.lang),['js','dsh-ui'])
})

test('the embedded guide fits the host budget and all its examples are complete HTML',()=>{
  const guide=readFileSync(new URL('../SKILL.md', import.meta.url),'utf8')
  assert.ok(guide.length<=3400)
  const examples = fences(guide).filter(f=>f.lang==='dsh-ui')
  assert.ok(examples.length)
  for (const example of examples) {
    assert.ok(example.closed)
    assert.ok(example.html.trimStart().startsWith('<'))
  }
})

test('an HTML or live fence is final only at a line boundary or a settled message',()=>{
  for (const tag of ['dsh-ui','genui v1','dsh-live v1']) {
    const source='```'+tag+'\n<b>完整</b>\n'
    const [end]=fences(source+'```')
    assert(!completeFence(end,'running'))
    assert(!completeFence(end,'interrupted'))
    assert(completeFence(end,'settled'))
    for(const tail of ['```foo','    ```','> ```','``']){
      assert(!completeFence(fences(source+tail)[0],'settled'),tail)
    }
    assert(completeFence(fences(source+' ```  \r\n后文')[0],'running'))
  }
})
