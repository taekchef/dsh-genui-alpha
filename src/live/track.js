// Scene uses the same map for dragging, placing, keyboard edits and a
// committed frame. Events carry the value in the author's units.
const radians=Math.PI/180
const lerp=(a,b,u)=>u===1?b:a+(b-a)*u
const unit=v=>Math.abs(v)<1e-12?0:v
export const axis=(t,i)=>({min:t.min[i],max:t.max[i],step:t.step})

export function trackPoint(t,value=t.value){
  if(Array.isArray(t.value)){
    return value.map((v,i)=>lerp(t.from[i],t.to[i],(v-t.min[i])/(t.max[i]-t.min[i])))
  }
  const u=(value-t.min)/(t.max-t.min)
  if(t.angles){
    const [start,end]=t.angles, angle=lerp(start,end,u)*radians
    return [t.center[0]+t.radius*unit(Math.cos(angle)),t.center[1]+t.radius*unit(Math.sin(angle))]
  }
  return t.from.map((x,i)=>lerp(x,t.to[i],u))
}

function snap({min,max,step},ticks){
  const last=Math.floor((max-min)/step+1e-8)
  const k=Math.min(last,Math.max(0,Math.round(ticks)))
  if(k===0)return min
  if(Math.abs((max-min)/step-k)<1e-8)return max
  // Avoid visible 0.30000000000000004 artefacts without merging fine ticks.
  const v=min+k*step, rounded=Number(v.toPrecision(14))
  return Math.abs(rounded-v)<step*1e-8?rounded:v
}

export function trackStep(t,value,ticks){
  if(Array.isArray(t.value)){
    return value.map((v,i)=>trackStep(axis(t,i),v,ticks[i]*Math.sign(t.to[i]-t.from[i])))
  }
  return snap(t,(value-t.min)/t.step+ticks)
}

export function trackValue(t,[x,y],previous=t.value,gesture){
  if(Array.isArray(t.value)){
    return [x,y].map((v,i)=>snap(axis(t,i),(v-t.from[i])/(t.to[i]-t.from[i])*(t.max[i]-t.min[i])/t.step))
  }
  let u
  if(t.angles){
    const dx=x-t.center[0],dy=y-t.center[1]
    if(Math.hypot(dx,dy)<t.radius*1e-6)return trackStep(t,previous,0)
    const [start,end]=t.angles
    const a=Math.atan2(dy,dx)/radians
    // Choose the copy nearest the arc. The two ends of a full turn
    // coincide, so preserve the end the reader was approaching.
    // For several turns, lift the pointer angle to the lap nearest the
    // previous pointer sample. The same position may name many values.
    const multi=Math.abs(end-start)>360
    const mid=multi ? gesture?.angle??lerp(start,end,(previous-t.min)/(t.max-t.min)) : (start+end)/2
    const angle=a+360*Math.round((mid-a)/360)
    u=(angle-start)/(end-start)
    // One whole turn can be a single tick. Retain the unsnapped phase
    // between pointer events, independently of preview and commit values.
    if(multi&&gesture)gesture.angle=lerp(start,end,Math.min(1,Math.max(0,u)))
    if(Math.abs(end-start)===360 && Math.min(Math.abs(u),Math.abs(1-u))<1e-10)
      u=previous-t.min>(t.max-t.min)/2?1:0
  }else{
    const [a,b]=t.from,dx=t.to[0]-a,dy=t.to[1]-b
    u=((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)
  }
  return snap(t,Math.min(1,Math.max(0,u))*(t.max-t.min)/t.step)
}
