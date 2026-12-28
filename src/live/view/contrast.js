export const rgb=color=>color.slice(1).match(/../g).map(hex=>parseInt(hex,16))
export function luminance(values){
  const [r,g,b]=values.map(v=>v/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
  return .2126*r+.7152*g+.0722*b
}

// Keep the original sRGB ink if it reads well. Otherwise mix just enough
// white or black into its channels to clear the contrast threshold.
export function readable(origin,background,label=false){
  const paper=luminance(background)
  const end=paper>.179?0:255
  const original=luminance(origin)
  const ratio=(Math.max(paper,original)+.05)/(Math.min(paper,original)+.05)
  // A foreground on a coloured badge can be quite legible and still
  // require a complete polarity reversal to reach 4.5. Respect that pair.
  if(ratio>=4.5||label&&ratio>=3&&(paper>original)===(end===255))return null
  const goal=label?Math.min(5.5,Math.max((paper+.05)/.05,1.05/(paper+.05))):4.5
  for(let i=0;i<=32;i++){
    const ink=origin.map(n=>Math.round(n+(end-n)*i/32))
    const light=luminance(ink)
    if((Math.max(paper,light)+.05)/(Math.min(paper,light)+.05)>=goal)
      return 'rgb('+ink.join(' ')+')'
  }
}

export function accentFor(color,dark){
  return readable(rgb(color),rgb(dark?'#283142':'#e4edfd'))||color
}
