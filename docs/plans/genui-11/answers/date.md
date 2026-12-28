按 UTC 记作 **2026 年 12 月 31 日 16:30**。你这边已经是元旦，接收方的日历还在上一年。

```dsh-live v1
@js
const [day,setDay]=useState("2027-01-01")
const [clock,setClock]=useState("00:30")
const [offset,setOffset]=useState(0)
const zones=[
  {value:0,label:"UTC +00:00"},
  {value:-180,label:"UTC −03:00"},
  {value:330,label:"UTC +05:30"},
  {value:540,label:"UTC +09:00"}
]
const zone=zones.find(z=>z.value===offset).label
const dateValid=day.length===10 && day>="1900-01-01" && day<="2099-12-31"
const ready=dateValid && clock.length===5
const instant=ready?Date.parse(day+"T"+clock+":00+08:00"):null
const remote=ready?new Date(instant+offset*60000).toISOString():""
const otherDay=remote.slice(0,10)
const turn=otherDay<day?"前一天":otherDay>day?"后一天":"同一天"
function Reading({label,day,time}) {
  return <Stack gap="xs">
    <Text size="caption" tone="muted">{label}</Text>
    <Text size="display" weight="bold">{time}</Text>
    <Text>{day}</Text>
  </Stack>
}
@end

<Grid min={196}>
  <Field label="我方日期" type="date" value={day} onChange={setDay}
    error={dateValid?"":"请选择 1900 到 2099 年内的日期"}/>
  <Field label="时间（UTC +08:00）" type="time" value={clock} onChange={setClock}
    error={clock.length===5?"":"请填写时间"}/>
</Grid>

<Select label="对方的 UTC 偏移" value={offset} options={zones} onChange={setOffset}/>

<Surface tone="subtle">
  {ready ? <Grid min={118}>
    <Reading label="我方 · UTC +08:00" day={day} time={clock}/>
    <Reading label={"对方 · "+zone} day={otherDay} time={remote.slice(11,16)}/>
  </Grid> : <Text>补全日期和时间后再换算。</Text>}
</Surface>

{ready ? "对方当地是"+turn+"。邀请函可以写成 "+otherDay+" "+remote.slice(11,16)+"（"+zone+"）。" : null}
```

这里按固定偏移换算。涉及夏令时的城市，要按会议当天当地的实际偏移填写。
