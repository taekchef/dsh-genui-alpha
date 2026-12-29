// Reading is an explicit prerequisite. Only the plugin's trusted configuration
// determines capabilities. Nothing in the answer or chat URL can enable them.
export function capabilities(config) {
  const read = config?.liveRead === true
  return {read,write:read && config.liveWrite === true,share:read && config.liveShare === true}
}
export const livePath = 'api/genui/live/'
export const maxSource = 512 * 1024

// Scheduling hints only. The Worker always parses the original source,
// including any strings, comments or templates resembling these boundaries.
export function checkpoints(body) {
  // Wait for the chunk after a trailing CR. Keep raw offsets, even for CRLF.
  const newline=/\r\n?|\n/g
  const ends=[]
  let start=0, lastTag=false, first=0, blank=0, match
  let maybeResult=false
  let scene=false, loose=0, nested=Infinity
  if (/^(?:[ \t]*\r?\n)*@js[ \t]*[\r\n]/.test(body)) {
    start=body.search(/^@end[ \t]*$/m)
    if (start<0) return []
    newline.lastIndex=start
  }
  while ((match=newline.exec(body))) {
    if (newline.lastIndex===body.length && match[0]==='\r') break
    const raw=body.slice(start,match.index)
    const line=raw.trim()
    // A blank line may seal a paragraph with an inline calculation.
    // Keep the earlier tag fallback even for a false positive here.
    const empty=!line && (lastTag || maybeResult)
    if (!line && lastTag) blank=newline.lastIndex
    maybeResult=!!line && (maybeResult || line.includes('}'))
    if (empty && ends.at(-1)===start) ends.pop()
    start=newline.lastIndex
    lastTag=false
    // Indented JSX inside a multiline expression or a drawing group is
    // usually unusable by itself. A dedent or empty line resumes probing.
    const indent=raw.length-raw.trimStart().length
    if (line && indent>nested) continue
    // A condition or list can finish on its own line, including the
    // dedented end of a multiline callback. Only the MDX tree can confirm it.
    const flow=line.endsWith('}') && (line.startsWith('{') && (scene || line.includes('<')) ||
      nested!==Infinity || /^[)\]}\s]+}$/.test(line))
    const expression=line.startsWith('{') && !line.endsWith('}')
    const layer=line.startsWith('<') && /<\/?(?:g|Group|Handle)\b/.test(line)
    const group=layer && line.endsWith('>') && !/\/>|<\//.test(line)
    nested=expression || group ? indent : Infinity
    if (/<(?:Scene|svg)\b/.test(line)) { scene=true; loose=0 }
    if (/<\/(?:Scene|svg)\s*>/.test(line)) scene=false
    lastTag=line.endsWith('>')
    if (!empty && !flow && !line.endsWith('/>') &&
      !/<\/(?:[A-Za-z][$\p{ID_Continue}]*)?[ \t]*>$/u.test(line)) continue
    // Batch loose paint (often just a backdrop or a label). Flush groups,
    // expressions and potential interactions without waiting for more marks.
    if (scene && !empty && !flow && !layer && line.startsWith('<') &&
        !/{\s*\.\.\.|\.\s*point\b|\bonPress\s*=/.test(line) && ++loose<3) continue
    loose=0
    first ||= start
    if (ends.length===4) ends.shift()
    ends.push(start)
  }
  // A batch can contain many children of an indivisible block. Reserve
  // one of the four parse attempts for an earlier candidate.
  const fallback=blank || first
  if (fallback<ends[0]) ends[0]=fallback
  return ends.reverse()
}
