import { fromMarkdown } from 'mdast-util-from-markdown'

// Keep non-UI code in the ordinal count, including code inside block quotes.
// Markdown parsers accept EOF as a closing fence; executing a partial script
// that way during streaming would repeatedly destroy local interactions.
export function fences(markdown) {
  const result = []
  function visit(node) {
    if (node.type === 'code') {
      const raw = markdown.slice(node.position.start.offset, node.position.end.offset)
      const open = /^(`{3,}|~{3,})/.exec(raw)?.[1]
      const end = raw.slice(raw.lastIndexOf('\n') + 1).trim().replace(/^(>\s*)+/, '')
      const closed = !!open && raw.includes('\n') && end.startsWith(open) && [...end].every(c => c === open[0])
      result.push({lang:node.lang, html:node.value, closed})
    }
    node.children?.forEach(visit)
  }
  visit(fromMarkdown(markdown))
  return result
}

export function assistantFences(node) {
  if (node?.kind !== 'assistant-step') return []
  // Keep the ordinals of earlier code blocks if this reply contains a view.
  const text = node.data.blocks.filter(b=>b.kind === 'text')
  if (!text.some(b=>b.text.includes('dsh-ui'))) return []
  return text.flatMap(b=>fences(b.text))
}
