import { fromMarkdown } from 'mdast-util-from-markdown'

// Keep every code ordinal. CommonMark accepts EOF as a closing fence, so
// check the source line before treating any fence as explicitly closed.
export function fences(markdown, part = 0) {
  const result = []
  function visit(node, parent) {
    if (node.type === 'code') {
      const {start,end} = node.position
      const raw = markdown.slice(start.offset, end.offset)
      const open = /^(`{3,}|~{3,})/.exec(raw)?.[1]
      const last = raw.split(/\r\n?|\n/).at(-1)
      const tail = last.trim().replace(/^(>\s*)+/, '')
      const live = parent.type === 'root' && (node.lang === 'genui' || node.lang === 'dsh-live') && node.meta === 'v1' &&
        /^(`{3,}|~{3,})[ \t]*(?:genui|dsh-live)[ \t]+v1[ \t]*(?:\r?\n|\r|$)/.test(raw)
      const closed = !!open && start.line < end.line && tail.startsWith(open) &&
        [...tail].every(c=>c===open[0]) && (parent.type!=='root' || /^ {0,3}(?:`+|~+)[ \t]*$/.test(last))
      const body = node.value.replace(/\r\n?/g,'\n')
      // mdast removes a final line break even at an open EOF. Preserve it for
      // the compiler's line boundary without inventing another line.
      const newline = !closed && /[\n\r]$/.test(raw) && end.line > start.line + 1
      result.push({lang:node.lang, meta:node.meta, html:node.value, closed, live, part,
        start:start.offset, body:newline ? body+'\n' : body,
        terminated:closed && /[\r\n]/.test(markdown[end.offset] ?? '')})
    }
    node.children?.forEach(child=>visit(child,node))
  }
  visit(fromMarkdown(markdown))
  return result
}

const textOf = b=>b?.kind==='text' ? b.text : undefined
export function assistantFences(node,cache) {
  if (node?.kind !== 'assistant-step' || node.visibility === 'hidden') return []
  const blocks = node.data.blocks
  // A DOM update can trigger several scans of one running snapshot. Compare
  // immutable strings by ordinal, even if the host mutated a block in place.
  // Only Markdown parsing is cached. liveSource still checks each mounted pre.
  const last=cache?.get(node)
  if (last && last.parts.length===blocks.length && blocks.every((b,i)=>textOf(b)===last.parts[i])) return last.items
  if (!blocks.some(b=>b?.kind === 'text' && /genui|dsh-(?:ui|live)/.test(b.text))) return []
  const items=blocks.flatMap((b,i)=>b?.kind === 'text' ? fences(b.text,i) : [])
  cache?.set(node,{parts:blocks.map(textOf),items})
  return items
}

// At the end of a chunk the closing delimiter can still turn into content.
export function completeFence(item,status) {
  return item.closed && (status==='settled' || status==='running' && item.terminated)
}

// The snapshot is the only source of executable bytes. The mounted code block
// can lag behind the snapshot. Never run ahead of what both agree on.
export function liveSource(item, rendered, status) {
  if (!item?.live || typeof rendered !== 'string') return
  const running = status === 'running'
  const closed = completeFence(item,status)
  const dom = rendered.replace(/\r\n?/g,'\n')
  const actual = item.body
  const strip = s=>s.replace(/\n+$/,'')
  if (!strip(dom) || strip(dom) !== strip(actual)) {
    if (!running || !strip(dom) || !actual.startsWith(dom)) return
    return {body:actual.slice(0,dom.length),phase:'open',settled:false}
  }
  return {body:actual,phase:closed ? 'closed' : running ? 'open' : 'stopped',
    settled:closed && status === 'settled'}
}

const openPrefix=body=>body.replace(/\n {0,3}(?:`+|~+)[ \t]*$/,'').replace(/\n$/,'')

// The host can settle a snapshot and update its <pre> in different frames.
// When both still agree on the entire running fragment, keep its last paint
// while waiting for the DOM. Never accept new executable bytes here.
export function pendingAppend(previous,item,rendered) {
  if (previous.phase!=='open' || typeof rendered!=='string') return false
  const known=openPrefix(previous.body).replace(/\n+$/,'')
  const dom=openPrefix(rendered.replace(/\r\n?/g,'\n'))
  const next=openPrefix(item.body)
  return !!known && dom.startsWith(known) && next.startsWith(known) &&
    (dom.startsWith(next) || next.startsWith(dom))
}

export function continues(previous,next) {
  if (previous.phase==='closed') return next.body===previous.body && next.phase!=='open'
  if (previous.phase==='stopped') return next.phase==='stopped' && next.body===previous.body
  // A chunk can end part way through the closing marker. Once Markdown
  // recognizes it, that line (and its preceding LF) leaves node.value.
  return next.body.startsWith(openPrefix(previous.body))
}

// The caller already matched the session, assistant node, fence and watcher.
// DSH can mark a reply settled one snapshot before its fractional anchor
// becomes a durable sequence number. Only bridge that change on the same DOM
// block with verified, unchanged, closed source.
export function continuesMessage(slot,block,anchor,running,source) {
  if ((!slot.running && running) || !continues(slot.source,source)) return false
  if (slot.anchor===anchor) return true
  if (running || slot.block!==block) return false
  return slot.running || (slot.source.settled && source.settled &&
    Number.isFinite(slot.anchor) && !Number.isInteger(slot.anchor) &&
    Number.isSafeInteger(anchor) && anchor>slot.anchor)
}
