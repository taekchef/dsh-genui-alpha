import { specs } from './catalog.js'

// A Live fence is also a Markdown document. An unmarked declaration is only
// meaningful if an actual control consumes the state pair. Never infer a
// general program from prose, code samples or a partial expression.
function formula(n, names) {
  const valid = x => formula(x, names)
  switch (n?.type) {
    case 'Literal': return n.value===null || ['string','boolean','number'].includes(typeof n.value)
    case 'Identifier': return names.has(n.name)
    case 'ArrayExpression': return n.elements.every(valid)
    case 'TemplateLiteral': return n.expressions.every(valid)
    case 'UnaryExpression': return ['+','-','!'].includes(n.operator) && valid(n.argument)
    case 'BinaryExpression':
    case 'LogicalExpression': return valid(n.left) && valid(n.right)
    case 'ConditionalExpression': return valid(n.test) && valid(n.consequent) && valid(n.alternate)
    case 'CallExpression': {
      const c=n.callee
      if (c.type!=='MemberExpression' || c.computed || !n.arguments.every(valid)) return false
      if (c.property.name==='toFixed') return valid(c.object)
      return c.object.name==='Math' && !names.has('Math') && Object.hasOwn(Math,c.property.name) &&
        typeof Math[c.property.name]==='function' && c.property.name!=='random'
    }
    default: return false
  }
}

export function stateDeclarations(logic) {
  const names=new Set(), pairs=new Map()
  for (const statement of logic) {
    if (statement.type!=='VariableDeclaration' || statement.kind!=='const') return
    for (const {id,init} of statement.declarations) {
      if (id.type==='Identifier' && formula(init,names)) {
        names.add(id.name)
        continue
      }
      if (id.type!=='ArrayPattern' || id.elements.length!==2 || !id.elements.every(e=>e?.type==='Identifier') ||
          init?.type!=='CallExpression' || init.callee.name!=='useState' ||
          init.arguments.length!==1 || !formula(init.arguments[0],names)) return
      const [value,set]=id.elements
      names.add(value.name)
      pairs.set(value.name,set.name)
    }
  }
  if (pairs.size) return pairs
}

export function usesPair(node,pairs) {
  if ((node.type==='mdxJsxFlowElement'||node.type==='mdxJsxTextElement') &&
      specs[node.name]?.props?.onChange) {
    const field=key=>node.attributes.find(a=>a.name===key)?.value?.data?.estree?.body[0]?.expression
    const check=node.name==='Checkbox'||node.name==='Switch'
    const value=node.name==='Disclosure' ? field('open') : field('value') ?? (check && field('checked'))
    const action=field('onChange')
    if (value?.type==='Identifier' && action?.type==='Identifier' && pairs.get(value.name)===action.name &&
        node.attributes.every(a=>a.name)) return true
  }
  return node.children?.some(child=>usesPair(child,pairs))
}
