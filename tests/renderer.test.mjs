import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { assistantFences, fences } from '../src/client/markdown.js'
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
test('the complete guidance fits the DSH prompt budget and its example is renderable',()=>{
  const guide=readFileSync('SKILL.md','utf8')
  assert.ok(guide.length<=3400)
  assert.ok(fences(guide).some(f=>f.lang==='dsh-ui' && f.closed))
})
