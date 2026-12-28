// A snapshot from the trusted host only. Model code never sees the host
// stylesheet, DOM or its font metrics. No arbitrary CSS crosses the port.
import {palette} from '../shared/live-palette.js'

export function liveTheme(stage) {
  const style=getComputedStyle(stage)
  const size=parseFloat(style.fontSize), leading=parseFloat(style.lineHeight)/size
  const weight=Number(style.fontWeight), font=style.fontFamily
  const vars={}
  if(size>=10 && size<=40) vars.size=size+'px'
  if(leading>=1 && leading<=3) vars.leading=String(leading)
  if(weight>=100 && weight<=900) vars.weight=String(weight)
  if(font && font.length<=512 && /^[\p{L}\p{N}\p{M}\s'".,_-]+$/u.test(font)) vars.font=font
  const colors={}
  for(const [name,token] of Object.entries(palette)){
    const value=style.getPropertyValue('--dsw-alias-'+token).trim()
    if(/^(?:#[\da-f]{3,8}|rgba?\([\d.,% /]+\))$/i.test(value) && CSS.supports('color',value)) colors[name]=value
  }
  // In DSH the absence of data-ds-dark-theme also means explicit *light*.
  // The OS preference only serves pages without a host palette.
  const dark=!!stage.closest('[data-ds-dark-theme],.dark,[data-theme="dark"]') ||
    (!stage.closest('[data-ds-light-theme],[data-theme="light"]') &&
      (style.colorScheme==='dark' || (!colors.paper && matchMedia('(prefers-color-scheme: dark)').matches)))
  return {dark,vars,colors}
}
