**体育课移到周三后，周五下午整段都能用。** 周一、周二也能连续做两小时课设。周三的高数和体育重叠了 35 分钟，需要先解决冲突。

```dsh-live v1
@js
const [sport,setSport]=useState("周三")
const [pad,setPad]=useState(15)
const days=["周一","周二","周三","周四","周五"]
const fmt=n=>Math.floor(n/60)+":"+String(n%60).padStart(2,"0")
const lessons=[
  ["周一","高数",810,905],["周二","英语",930,1020],
  ["周三","高数",810,905],[sport,"体育",870,960],["周四","实验",840,990]
].map(([日期,课程,开始,结束],i)=>({编号:i+1,日期,课程,开始,结束}))
const at=useInspect(lessons,"编号",{fallback:4})
const current=at.display
const math=lessons[2],pe=lessons[3]
const overlap=math.日期===pe.日期?Math.max(0,Math.min(pe.结束,math.结束)-Math.max(pe.开始,math.开始)):0
function free(day) {
  const slots=lessons.filter(d=>d.日期===day).sort((a,b)=>a.开始-b.开始)
  let best=0,from=780,t=780
  for(const row of [...slots,{开始:1080+pad,结束:1080}]){
    const len=row.开始-pad-t
    if(len>best){best=len;from=t}
    t=Math.max(t,row.结束+pad)
  }
  return {日期:day,最长空档:fmt(from)+"–"+fmt(from+best),分钟:best,够两小时:best>=120?"可以":"不够"}
}
const result=days.map(free)
@end

<Select label="体育课安排" presentation="segments" value={sport} onChange={setSport}
  options={["周三","周五"].map(value=>({value,label:value+"下午"}))}/>

<Plot data={lessons} title="下午课程" xDomain={[780,1080]} inspect={at}>
  <IntervalMark row="日期" start="开始" end="结束" label="课程" rows={days} format="minuteOfDay"/>
</Plot>

<Row justify="between" align="baseline">
  <Text weight="medium">{current.日期} · {current.课程}　{fmt(current.开始)}–{fmt(current.结束)}</Text>
  <Text tone={overlap?"danger":"accent"} weight="bold">{overlap?pe.日期+"重叠 "+overlap+" 分钟":"课时无重叠"}</Text>
</Row>

<Slider label="每堂课前后留出" min={0} max={30} step={5} value={pad} unit="分钟" onChange={setPad}/>

**能安排两小时的日子**　{result.filter(x=>x.分钟>=120).map(x=>x.日期).join("、")}

<Table data={result} columns={["日期","最长空档","分钟","够两小时"]}/>
```

只统计 13:00 到 18:00 之间的时间。课前课后的缓冲计入空档计算，图上保留原始上课时间。
