// A common Handle callback maps a point into application units and calls
// one setter. Extract the *argument* of that call. The original callback
// is never invoked by a preview. Unsupported code remains commit-only.
const id=name=>({type:'Identifier',name})
const scalar=kind=>kind==='constant'||kind==='scalar'
const derived=kinds=>kinds.some(k=>k==='scalar')?'scalar':'constant'
const arrow=n=>n?.type==='ArrowFunctionExpression' && !n.async &&
  n.params.every(p=>p.type==='Identifier' && p.name!=='Math')

export function projection(handler,locals,definitions,point) {
  const resolve=(n,scope)=>n.type==='Identifier' && definitions.get(scope[n.name])
  const candidate=resolve(handler,locals) || {fn:handler,scope:locals}
  if(!arrow(candidate.fn) || candidate.fn.params.length!==1)return
  const captures=new Set(), helpers=new Map(), active=new Set()
  let left=256, setter, body
  function visit({fn,scope},args,root=false){
    if(!arrow(fn)||fn.params.length!==args.length||active.has(fn))return
    active.add(fn)
    const names=new Map(fn.params.map((p,i)=>[p.name,args[i]]))
    // A reused helper cannot silently bind to a same-named local at the
    // Handle site. Free values must be lexical and scalar at render time.
    const visible=name=>name!=='Math' && !names.has(name) && name in scope && scope[name]===locals[name]
    const math=n=>n.type==='MemberExpression' && !n.computed && n.object.type==='Identifier' &&
      n.object.name==='Math' && !('Math' in scope) && n.property.name!=='random' &&
      Object.hasOwn(Math,n.property.name) && Math[n.property.name]
    function kind(n){
      if(!n||--left<0)return
      switch(n.type){
        case 'Identifier':
          if(names.has(n.name))return names.get(n.name)
          if(!visible(n.name))return
          captures.add(n.name)
          return 'constant'
        case 'Literal':return Number.isFinite(n.value)?'constant':undefined
        case 'MemberExpression':
          if(Number.isFinite(math(n)))return 'constant'
          if(n.computed && n.property.type==='Literal' && [0,1].includes(n.property.value) &&
              kind(n.object)==='point')return 'scalar'
          return
        case 'UnaryExpression': {
          const v=kind(n.argument)
          return ['+','-','!'].includes(n.operator)&&scalar(v)?v:undefined
        }
        case 'BinaryExpression': {
          const values=[kind(n.left),kind(n.right)]
          if(['+','-','*','/','%','**'].includes(n.operator)&&values.every(scalar))return derived(values)
          return
        }
        case 'ConditionalExpression': {
          // Check both branches even when the first pointer sample takes
          // only one of them. Never call an author's predicate or getter.
          const test=n.test
          const args=test.type==='BinaryExpression' && ['<','>','<=','>=','===','!=='].includes(test.operator)
            ? [test.left,test.right] : [test]
          const values=[...args,n.consequent,n.alternate].map(kind)
          if(values.every(scalar))return derived(values)
          return
        }
        case 'ArrayExpression':
        case 'ObjectExpression': {
          if(n.properties?.some(p=>p.type!=='Property'||p.kind!=='init'||p.computed||p.method||
            p.key.type!=='Identifier'||p.key.name==='__proto__'))return
          const values=(n.elements??n.properties.map(p=>p.value)).map(kind)
          if(values.every(scalar)&&derived(values)==='scalar')return 'record'
          return
        }
        case 'CallExpression': {
          const f=n.callee, values=n.arguments.map(kind)
          if(!values.every(k=>k==='point'||scalar(k)))return
          if(typeof math(f)==='function' && values.every(scalar))return derived(values)
          const helper=resolve(f,scope)
          if(!helper||!visible(f.name))return
          const result=visit(helper,values)
          if(result)helpers.set(f.name,helper.fn)
          return result
        }
      }
    }
    const block=fn.body.type==='BlockStatement'
    const init=block?fn.body.body.slice(0,-1):[]
    for(const statement of init){
      if(statement.type!=='VariableDeclaration'||statement.kind!=='const')return
      for(const d of statement.declarations){
        const v=kind(d.init)
        if(d.id.type!=='Identifier'||d.id.name==='Math'||!v)return
        names.set(d.id.name,v)
      }
    }
    const last=block?fn.body.body.at(-1):fn.body
    let result=block?last?.type==='ReturnStatement'?last.argument:root&&last?.expression:last
    if(root){
      if(result?.type!=='CallExpression'||result.callee.type!=='Identifier'||
          !visible(result.callee.name)||result.arguments.length!==1)return
      setter=result.callee
      result=result.arguments[0]
      body={...fn,expression:false,body:{type:'BlockStatement',body:[...init,{type:'ReturnStatement',argument:result}]}}
    }
    const resultKind=kind(result)
    active.delete(fn)
    return resultKind
  }
  const type=visit(candidate,[point?'point':'scalar'],true)
  if(!type || type==='constant' || captures.size>32)return
  for(const name of captures)if(helpers.has(name))return
  // The expression and helpers live outside author scope. No getters,
  // ambient functions, mutable Math methods or mounted setters are in scope.
  const params=[...captures].map(id)
  const declarations=[...helpers].map(([name,init])=>({type:'VariableDeclaration',kind:'const',
    declarations:[{type:'VariableDeclarator',id:id(name),init}]}))
  const map={type:'ArrowFunctionExpression',params:[id('Math'),...params],
    body:{type:'BlockStatement',body:[...declarations,{type:'ReturnStatement',argument:body}]}}
  return {point:type==='point'?null:point,map,args:{type:'ArrayExpression',elements:[setter,...params]}}
}
