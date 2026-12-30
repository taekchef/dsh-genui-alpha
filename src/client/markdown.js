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

// Only extend a root fence already recognized by mdast, with no indentation
// to strip and an exact literal body through EOF. Reparse any possible fence
// line, including a delimiter at the old EOF followed by just whitespace.
function appendOpen(previous,text) {
  const item=previous.items.at(-1), old=previous.text
  if (!item?.live || item.closed || !text.startsWith(old)) return
  if (item.start && old[item.start-1]!=='\n') return
  const start=old.indexOf('\n',item.start)+1
  if (!start || item.body!==old.slice(start)) return
  if (/[\r\t\0`~]/.test(text.slice(old.lastIndexOf('\n')+1))) return
  const body=text.slice(start)
  const html=body.endsWith('\n') ? body.slice(0,-1) : body
  return [...previous.items.slice(0,-1),{...item,body,html}]
}

const textOf = b=>b?.kind==='text' ? b.text : undefined
export function assistantFences(node,cache,row=node) {
  if (node?.kind !== 'assistant-step' || node.visibility === 'hidden') {
    cache?.delete(row)
    return []
  }
  // DSH replaces the snapshot Node as it streams. Cache only pure Markdown
  // results by row and text ordinal. liveSource still checks each mounted pre.
  const {blocks,status}=node.data
  const last=cache?.get(row)
  const same=last && last.key===node.key && last.anchor===node.anchorSeq && last.status===status
  if (same && last.parts.length===blocks.length && last.parts.every((p,i)=>p?.text===textOf(blocks[i]))) return last.items
  if (!blocks.some(b=>b?.kind==='text' && /genui|dsh-(?:ui|live)/.test(b.text))) {
    cache?.delete(row)
    return []
  }
  const parts=Array.from(blocks,(b,i)=>{
    const text=textOf(b)
    if (text===undefined) return
    const old=same && last.parts[i]
    if (old && text===old.text) return old
    const appended=old && status==='running' && appendOpen(old,text)
    return {text,items:appended || fences(text,i)}
  })
  const items=parts.flatMap(part=>part?.items ?? [])
  cache?.set(row,{key:node.key,anchor:node.anchorSeq,status,parts,items})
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
