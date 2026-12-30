import {test} from 'node:test'
import assert from 'node:assert/strict'
import {assistantFences, liveSource} from '../src/client/markdown.js'

const js='```js\n1\n```\n\n'
const open=js+'```genui v1\n'
const block=text=>({kind:'text',text})
const node=(text,status='running')=>({
  kind:'assistant-step',key:'step',anchorSeq:1.5,data:{status,blocks:[block(text)]}
})

test('a new snapshot can extend a literal open body without reparsing the earlier code or mutating the last snapshot',()=>{
  const row={},cache=new WeakMap()
  const read=(text,status)=>assistantFences(node(text,status),cache,row)
  const first=read(open+'<Text>')
  const next=read(open+'<Text>甲</Text>\n\n')
  assert.equal(next[0],first[0])
  assert.equal(first[1].body,'<Text>')
  assert.equal(next[1].html,'<Text>甲</Text>\n')
  assert.equal(next[1].body,'<Text>甲</Text>\n\n')
  assert.equal(liveSource(next[1],'<Text>乙</Text>','running'),undefined)
  assert.equal(liveSource(next[1],'<Text>甲','running').body,'<Text>甲')
  const closed=read(open+'<Text>甲</Text>\n\n```')
  assert.notEqual(closed[0],first[0])
  assert.equal(closed[1].closed,true)
  const rewritten=read(open+'<Text>甲</Text>\n\n```x')
  assert.equal(rewritten[1].closed,false)
  assert.equal(rewritten[1].body,'<Text>甲</Text>\n\n```x')
  for (const status of ['settled','interrupted']) {
    const before=read(open+'old')
    const after=read(open+'old',status)
    assert.notEqual(after[0],before[0])
    assert.deepEqual(after,assistantFences(node(open+'old',status)))
  }
})

test('cached and full Markdown agree at every split of closing lines, indentation, escapes and later fences',()=>{
  const cases=[
    open+'<Text>读数😀</Text>\n\n`\n`` \n``` \t\n尾声',
    open+'abc\t\n\t```\n    ```\n `\t\n  ```x\n   ````  \n'+open+'123\n```',
    open+'a\0b\nc\r\nd\re\n\n```\r\n',
    '~~~dsh-live\tv1\r\n\t内容\r\n ~~\n  ~~~ \n后文',
    '````genui v1\n```  \n\n````\n'+open+'x\n```',
    '   ```genui v1\n   abc\n\tdef\n    ghi\n   ```',
    '- 子项\n\n  ```genui v1\n  示例\n  ```\n\n'+open+'x',
    '> ```genui v1\n> 引用\n> ```\n\n'+open+'结果',
    '````md\n'+open+'示例\n```\n````',
    '```genui v1 extra\n不是可执行的围栏\n```'
  ]
  for (const text of cases) {
    const row={},cache=new WeakMap()
    for (let i=1;i<=text.length;i++) {
      const snapshot=node(text.slice(0,i))
      assert.deepEqual(assistantFences(snapshot,cache,row),assistantFences(snapshot),JSON.stringify(text.slice(0,i)))
    }
  }
})

test('recycled rows, different keys and changed block ordinals cannot supply stale code',()=>{
  const row={},cache=new WeakMap()
  const read=(snapshot,target=row)=>{
    const items=assistantFences(snapshot,cache,target)
    assert.deepEqual(items,assistantFences(snapshot))
    return items
  }
  const first=read(node(open+'x'))
  assert.notEqual(read(node(open+'xy'),{})[0],first[0])
  for (const change of [{key:'other'},{anchorSeq:7},{visibility:'hidden'},{kind:'user'}]) {
    const before=read(node(open+'x'))
    const after=read({...node(open+'xy'),...change})
    assert.notEqual(after[0],before[0])
    assert.notEqual(read(node(open+'xyz'))[0],before[0])
  }
  const snapshot=node(open+'old')
  const blocks=snapshot.data.blocks
  blocks.unshift(block(js),{kind:'reasoning',text:open+'private'})
  const previous=read(snapshot)
  blocks[2].text+=' body'
  assert.equal(read(snapshot)[0],previous[0])
  blocks[2].text=open+'new'
  assert.equal(read(snapshot).at(-1).body,'new')
  delete blocks[0]
  assert.equal(read(snapshot).length,2)
  blocks.shift()
  assert.equal(read(snapshot).at(-1).part,1)
  blocks[1].kind='tool'
  assert.deepEqual(read(snapshot),[])
})
