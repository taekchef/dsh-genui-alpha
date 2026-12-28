**印刷最多可以延迟 3 天。** 原计划 3 月 9 日验收完，晚 3 天会把验收推到开幕当天。若要留出一整天机动，最多延迟 2 天。

```dsh-live v1
@js
const [delay,setDelay]=useState(2)
const start=6+delay
const tasks=[
 ["定稿",1,3],["印刷",3,start],["联系场地",3,5],
 ["布展",start,start+3],["验收",start+3,start+4]
].map(([任务,首日,边界])=>({任务,首日,次日边界:边界,末日:边界-1,天数:边界-首日}))
const at=useInspect(tasks,"任务",{fallback:"印刷"})
const r=at.display
const left=12-(start+3)
const [detail,setDetail]=useState(false)
@end

<Slider label="印刷延迟" min={0} max={5} value={delay} onChange={setDelay} unit="天"/>

<Plot data={tasks} title="3 月布展日程" xDomain={[1,15]} inspect={at}>
  <IntervalMark row="任务" start="首日" end="次日边界" format="day"/>
</Plot>

<Row align="baseline" justify="between">
  <Text weight="medium">{r.任务} · 3 月 {r.首日}{r.末日===r.首日?"":"–"+r.末日} 日</Text>
  <Value unit="天">{r.天数}</Value>
</Row>

<Surface tone="subtle">
  <Stack gap="xs">
    <Text tone={left<0?"danger":"accent"} size="title" weight="bold">{left>0?"还余 "+left+" 天":left===0?"开幕当天验收":"晚了 "+(-left)+" 天"}</Text>
    <Text>3 月 {start+3} 日完成验收，开幕安排在 3 月 12 日晚。</Text>
  </Stack>
</Surface>

<Disclosure label="逐项看日期" open={detail} onChange={setDetail}>
  <Table data={tasks} columns={["任务","首日","末日","天数"]} inspect={at}/>
</Disclosure>
```

印刷和联系场地可以同时做，布展要等两边都结束。按连续自然日计算，验收当天白天能完工就算赶得上。
