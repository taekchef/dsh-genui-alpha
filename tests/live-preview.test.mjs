import test from 'node:test'
import assert from 'node:assert/strict'
import {previews} from '../src/live/view/preview.js'

function session(t){
  const tasks=[],sent=[],painted=[],frames=[]
  const original=globalThis.requestAnimationFrame
  globalThis.requestAnimationFrame=fn=>tasks.push(fn)-1
  t.after(()=>{
    if(original)globalThis.requestAnimationFrame=original
    else delete globalThis.requestAnimationFrame
  })
  const view=previews(m=>sent.push(m),frame=>{painted.push(frame.tree);frames.push(frame)})
  const show=(frameRev,invalidated=[])=>view.show({frameRev,tree:'frame'+frameRev,invalidated})
  const move=x=>view.update('a',[x,5])
  const tick=()=>{
    assert.equal(tasks.length,1)
    tasks.shift()()
    return sent.at(-1)
  }
  const respond=(m,tree)=>view.result({...m,tree})
  show(1)
  return {view,move,show,tick,respond,sent,painted,tasks,frames}
}

test('cancel resumes drawing measurement without replaying a previous invalidation',async t=>{
  const {view,move,show,tick,respond,frames}=session(t)
  show(2,['b'])
  move(10)
  respond(tick(),'temporary')
  assert.equal(frames.at(-1).preview,true)
  view.update('a',null)
  await Promise.resolve()
  assert.deepEqual(frames.at(-1),{frameRev:2,tree:'frame2',invalidated:[],restored:true})
})

test('a drag keeps one preview in flight, follows streaming updates and ignores late responses',async t=>{
  const {view,move,show,tick,respond,painted,tasks,sent}=session(t)
  move(10)
  move(20)
  const first=tick()
  assert.deepEqual(first.value,[20,5])
  move(30)
  move(40)
  assert.equal(tasks.length,0)
  show(2)
  respond(first,'stale')
  const second=tick()
  assert.equal(second.frameRev,2)
  assert.deepEqual(second.value,[40,5])
  respond(second,'40')
  move(50)
  const late=tick()
  view.update('a',null)
  assert.equal(sent.at(-1).type,'previewEnd')
  await Promise.resolve()
  move(60)
  respond(late,'late')
  respond(tick(),'60')
  show(3,['a'])
  assert.equal(view.active,false)
  assert.deepEqual(painted,['frame1','frame2','40','frame2','60','frame3'])
})

test('only the owning commit may leave the temporary tree and the next real paint restores actions',t=>{
  const {view,move,show,tick,respond,painted}=session(t)
  move(10)
  respond(tick(),'temporary')
  move(20)
  const last=tick()
  const commit={kind:'onCommit',target:'a'}
  assert.equal(view.accept({kind:'onCommit',target:'b'}),false)
  assert.equal(view.accept(commit),true)
  assert.equal(view.accept(commit),false)
  assert.equal(view.accept({kind:'onPress',target:'b'}),false)
  respond(last,'late')
  show(2)
  assert.equal(view.accept({kind:'onPress',target:'b'}),true)
  assert.deepEqual(painted,['frame1','temporary','frame2'])
})
