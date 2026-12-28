我会选 **第 4 排 3、4、5 号**。你们三人的中心只偏左一个座位，还能比第 6 排坐近两排。

指向一组三连座看位置，点一下固定。也可以直接选表格里的那一排。

```dsh-live v1
@js
const others={2:[8,9],4:[8],6:[]}
const rows=[
  {排:2, start:1},
  {排:4, start:3},
  {排:6, start:4}
].map(r=>({...r,三连座:r.start+"、"+(r.start+1)+"、"+(r.start+2)+" 号",相对中线:r.start===4?"正中":"偏左 "+(4-r.start)+" 座"}))
const at=useInspect(rows,"排",{fallback:4})
function Seat({n,y,active=false,free=false}) {
  const x=64+41*(n-1)
  return <g>
    <rect x={x-17} y={y-16} width="34" height="32" rx="6" fill={active?"#10675e":free?"#e1f4ee":"#e8edf2"} stroke={free?"#137a6c":"none"} />
    <text x={x} y={y+5} textAnchor="middle" fontSize="14" fill={active?"#fff":free?"#14574e":"#768499"}>{n}</text>
  </g>
}
function Aisle({row,y}) {
  const ns=Array.from({length:9},(_,i)=>i+1)
  const inGroup=n=>n>=row.start && n<row.start+3
  return <g>
    <text x="21" y={y+5} fontSize="13" textAnchor="middle" fill="currentColor">{row.排} 排</text>
    {ns.filter(n=>!inGroup(n)).map(n=><Seat key={n} n={n} y={y} free={others[row.排].includes(n)} />)}
    <g {...at.bind(row.排)}>
      <rect x={44+41*(row.start-1)} y={y-19} width="122" height="38" fill="transparent" />
      {ns.filter(inGroup).map(n=><Seat key={n} n={n} y={y} active={row.排===at.display.排} free />)}
    </g>
  </g>
}
@end

<Scene viewBox="0 0 424 177" alt="每排三个相连空位可以直接点选。舞台中线正对五号。">
  <rect x="108" y="2" width="240" height="25" rx="6" fill="#e2e8f0"/>
  <text x="228" y="19" textAnchor="middle" fontSize="13" fill="#334155">舞台</text>
  <line x1="228" y1="27" x2="228" y2="174" stroke="#0d9488" strokeDasharray="4 3" strokeWidth="2"/>
  {rows.map((r,i)=><Aisle key={r.排} row={r} y={55+47*i}/>)}
</Scene>

**第 {at.display.排} 排**　{at.display.三连座}，{at.display.相对中线}。{at.pinned!=null?"已固定，点另一组可切换。":""}

<Table data={rows} columns={["排","三连座","相对中线"]} inspect={at} />
```

浅绿是其他空座，灰色已售。如果更看重居中，就选第 6 排。
