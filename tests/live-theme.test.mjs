import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {compile} from '../src/live/compiler.js'
import {createRuntime} from '../src/live/runtime.js'
import {validateTree,verifyTree} from '../src/live/runtime-check.js'

test('an open viewport sees a complete drawing layer through nested static scopes',()=>{
  const layer='<Scene viewBox="0 0 100 50" alt="标记">\n<g><polygon points="2,2 10,2 8,12"/></g>\n'
  for(const [start,end] of [
    ['<Theme accent="teal">\n<>\n<Theme>\n','</Theme>\n</>\n</Theme>'],
    ['<Fragment>\n<Theme>\n','</Theme>\n</Fragment>']
  ]){
    const prefix='<Viewport>\n'+start+layer
    const closed=prefix+'</Scene>\n'+end+'\n</Viewport>'
    assert.equal(compile(prefix,'open').code,compile(closed).code)
  }
  for(const before of ['<Local>','<Theme {...props}>','<Theme children={extra}/>','<Theme>\n{extra}']){
    assert.equal(compile('<Viewport>\n'+before+'\n'+layer,'open'),null)
  }
})

test('Split and Viewport count actual children through Theme on both sides of the worker boundary',()=>{
  let id=0
  const node=(tag,k=[],p={})=>({id:'n'+ ++id,tag,k,p,events:[]})
  const theme=(...k)=>node('Theme',k,{accent:'teal'})
  const scene=()=>node('Scene',[],{box:[0,0,100,50],alt:'标记'})
  for(const check of [verifyTree,validateTree]){
    check([node('Split',[theme(theme(node('Box')),node('Surface'))])])
    check([node('Viewport',[theme(),theme(theme(scene()))])])
    for(const invalid of [
      node('Split',[theme(),node('Box')]),
      node('Split',[theme(node('Box'),node('Surface')),node('Box')]),
      node('Viewport',[theme()]),
      node('Viewport',[theme(scene(),theme(scene()))]),
      node('Viewport',[theme(theme(node('Surface')))])
    ])assert.throws(()=>check([invalid]),{code:'CHILD'})
  }
})

test('local array results keep their grouping through per-item and shared themes',async t=>{
  const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))
  let frame,fault
  const app=await createRuntime(wasm,m=>{
    if(m.type==='frame')frame=m.frame
    if(m.type==='fault')fault=m.code
  })
  t.after(app.dispose)
  const body=`@js
function Pair(){return [<Theme><Surface>甲</Surface></Theme>,<Theme><Surface>乙</Surface></Theme>]}
function Shared(){return [<Theme><Theme><Surface>丙</Surface></Theme><Surface>丁</Surface></Theme>]}
function Inline(){return [<Theme>数量</Theme>,<Theme><Theme>{0}</Theme></Theme>]}
function One(){return [<Theme/>,<Theme><Surface>戊</Surface></Theme>]}
@end

<Split><Pair/><Shared/></Split>

<Row><Inline/><One/></Row>`
  app.receive({type:'source',body,phase:'closed',sourceRev:1})
  assert.equal(fault,undefined)
  const nodes=[...validateTree(frame.tree).values()]
  const boxes=nodes.filter(n=>n.tag==='Box')
  assert.deepEqual(nodes.find(n=>n.tag==='Split').k,boxes)
  assert.deepEqual(boxes.map(n=>n.k.map(c=>c.tag)),[['Theme','Theme'],['Theme']])
  const row=nodes.find(n=>n.tag==='Row')
  assert.deepEqual(row.k.map(n=>n.tag),['Theme','Theme','Theme','Theme'])
  assert.equal(row.k[0].k[0],'数量')
  assert.equal(row.k[1].k[0].k[0],0)
})
