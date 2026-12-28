// Consume TeX as Markdown text before MDX can interpret a brace group as
// JavaScript. Code spans, JSX attributes and JS strings use their own parsers.
function tokenize(effects,ok,nok) {
  let close
  return start
  function start(code) {
    effects.enter('liveMath')
    effects.consume(code) // backslash
    return open
  }
  function open(code) {
    if (code!==40 && code!==91) return nok(code)
    close=code===40 ? 41 : 93
    effects.consume(code)
    return body
  }
  function body(code) {
    if (code===null) return nok(code)
    if (code<=-3) {
      // Preserve micromark's line tokens when joining Markdown chunks.
      effects.enter('liveMathLine')
      effects.consume(code)
      effects.exit('liveMathLine')
      return body
    }
    effects.consume(code)
    return code===92 ? escape : body
  }
  function escape(code) {
    if (code===null) return nok(code)
    if (code<=-3) return body(code)
    if (code!==close) {
      effects.consume(code)
      return body
    }
    // The last Markdown chunk needs its own event pair even if it
    // contains just the delimiter.
    effects.enter('liveMathClose')
    effects.consume(code)
    effects.exit('liveMathClose')
    effects.exit('liveMath')
    return ok
  }
}

export const mathSyntax={text:{92:{name:'liveMath',tokenize}}}
export const mathNodes={
  enter:{liveMath(token){
    const raw=this.sliceSerialize(token)
    this.enter({type:'liveMath',display:raw[1]==='[',value:raw.slice(2,-2).trim()},token)
  }},
  exit:{liveMath(token){this.exit(token)}}
}
