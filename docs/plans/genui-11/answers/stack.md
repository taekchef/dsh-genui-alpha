**周四出杯最多，共 140 杯。** 店内只有 39 杯，外带却有 101 杯，约占 72%。如果只看店内订单，会低估这一天的工作量。

```dsh-live v1
@js
const rows=[
  ["周一",68,32],["周二",58,52],["周三",47,39],
  ["周四",39,101],["周五",61,69]
].map(([日期,店内,外带])=>({日期,店内,外带,合计:店内+外带}))
const [ratio,setRatio]=useState(false)
const at=useInspect(rows,"日期",{fallback:"周四"})
const r=at.display
const graph=ratio?rows.map(v=>{
  const part=Math.round(100*v.店内/v.合计)
  return {日期:v.日期,店内:part,外带:100-part}
}):rows
@end

<Plot title={ratio?"每日构成":"每日出杯量"} data={graph} x="日期" y={["店内","外带"]} unit={ratio?"%":"杯"} inspect={at}>
  <BarMark stack/>
</Plot>

<Switch label="按各日占比比较" value={ratio} onChange={setRatio}/>

**{r.日期}**　店内 {r.店内} 杯，外带 {r.外带} 杯。外带约占 {100-Math.round(100*r.店内/r.合计)}%。

<Table data={rows} columns={["日期","店内","外带","合计"]} unit="杯" inspect={at} sortable/>
```

看工作量时用杯数，比较订单构成时切到占比。表里始终保留原始杯数。
