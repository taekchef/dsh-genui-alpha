// Small synchronous reference model. It never reads a real view, records input or sends messages.
// Each symbol is a *logical outcome*, including lifecycle signals that could precede a paint.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'

const initial={epoch:3,binding:91,value:8,visible:true,enabled:true,hasField:false}
const base=Object.freeze({...initial,value:0})
const choice=Object.freeze({epoch:3,binding:91,seq:11,value:0}) // already approved outside the view
const states={
  keep:base,
  change:{...base,value:8},
  hidden:{...base,visible:false},
  disabled:{...base,enabled:false},
  replaced:{...base,binding:92},
  editor:{...base,hasField:true}
}
function matches(ticket,s){
 return !!ticket&&ticket.epoch===s.epoch&&ticket.binding===s.binding&&
   Object.is(ticket.value,s.value)&&s.visible&&s.enabled&&!s.hasField
}
const outcome={alphabet:Object.keys(states),length:4,total:0,latestOnlyWrong:0,stickyWrong:0}
function check(trace){
 // Reference: revocations are applied for every observation, and never reissued passively.
 let confirmed=choice
 for(const symbol of trace){
  const state=states[symbol]
  if(!matches(confirmed,state))confirmed=null
 }
 // Coalesced: keep the last image, a sticky barrier and one invalidation bit for this binding.
 let field=false,invalid=false,latest
 for(const symbol of trace){
  latest=states[symbol]
  field ||= latest.hasField
  invalid ||= !latest.enabled||!latest.visible||latest.binding!==choice.binding||
    latest.epoch!==choice.epoch||latest.value!==choice.value
 }
 const naive=matches(choice,latest)
 const guarded=!field&&!invalid&&naive
 outcome.total++
 if(naive!==!!confirmed)outcome.latestOnlyWrong++
 if(guarded!==!!confirmed)outcome.stickyWrong++
}
function visit(t){
 if(t.length===outcome.length)return check(t)
 for(const k of outcome.alphabet)visit(t.concat(k))
}
visit([])
assert.equal(outcome.total,6**4)
assert.equal(outcome.latestOnlyWrong,6**3-1)
assert.equal(outcome.stickyWrong,0)

// A watermark means processed. Proof of acceptance and a matching visible frame are separate.
function eligible({ticket=choice,state=base,through=11,rejected=false,painted=true,confirmed=true,
  source='closed',completed=true,fieldSeen=false,pending=false,editSeen=false}={}){
 return confirmed&&source==='closed'&&completed&&!pending&&!fieldSeen&&!editSeen&&
   !rejected&&painted&&through>=ticket.seq&&matches(ticket,state)?ticket:null
}
assert.equal(eligible().value,0)
const failures=[{through:10},{through:12,rejected:true},{painted:false},{source:'open'},
 {source:'stopped'},{completed:false},{pending:true},{fieldSeen:true},{editSeen:true},
 {confirmed:false},{state:initial},{state:{...base,epoch:4}},{state:states.disabled}]
for(const change of failures)assert.equal(eligible(change),null)

// The request can lose a frozen item during the final check. It cannot acquire a different item.
const confirmFrozen=(frozen,reply)=>frozen&&reply&&['seq','epoch','binding','value']
 .every(k=>frozen[k]===reply[k])?frozen:null
const frozen=eligible()
assert.equal(confirmFrozen(frozen,choice),choice)
for(const mismatch of [null,{...choice,seq:12},{...choice,epoch:4},{...choice,binding:92},{...choice,value:8}])
 assert.equal(confirmFrozen(frozen,mismatch),null)
assert.equal(confirmFrozen(null,choice),null)
const result={...outcome,negativeEligibilityCases:failures.length,
  note:'Single already-approved Slider. Exhaustive four-observation toy model, not measured error rates or product tests.'}
writeFileSync('receipts-result.json',JSON.stringify(result,null,2)+'\n')
console.log(result)
