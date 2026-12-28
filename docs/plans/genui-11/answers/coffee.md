用 **23 克豆、346 克水**。分三次注水，秤上依次看到 **46、208、346 克** 就停。下面可以换成你的杯量和比例。

```dsh-live v1
@js
const [target, setTarget] = useState(300)
const [ratio, setRatio] = useState(15)
const [expanded, setExpanded] = useState(false)
const beans = target / (ratio-2)
const water = Math.round(beans*ratio)
const first = Math.round(beans*2)
const second = Math.round(water*0.6)
function Amount({label,n}) {
  return <Stack gap="xs">
    <Text tone="muted" size="caption">{label}</Text>
    <Value unit="克" size="display">{n}</Value>
  </Stack>
}
@end

<Surface tone="subtle">
  <Grid min={118}>
    <Amount label="咖啡豆" n={Math.round(beans)}/>
    <Amount label="总注水量" n={water}/>
  </Grid>
  <NumberField label="成品重量" value={target} min={100} max={900} step={10} unit="克" onChange={setTarget}/>
  <Select presentation="segments" label="粉水比" value={ratio} onChange={setRatio}
    options={[14,15,16,17].map(n=>({value:n,label:"1∶"+n}))}/>
</Surface>

### 电子秤不用清零

<Table unit="克" columns={["步骤","本次注水","秤上累计"]} data={[
  {步骤:"闷蒸 30 秒", 本次注水:first, 秤上累计:first},
  {步骤:"第一段", 本次注水:second-first, 秤上累计:second},
  {步骤:"第二段", 本次注水:water-second, 秤上累计:water}
]}/>

<Disclosure label="为什么注水量比成品多？" open={expanded} onChange={setExpanded}>
  <Text>这里按每克粉留住 2 克水估算。先用 {target} 除以 {ratio-2} 算出粉量，再乘 {ratio} 得到总注水量。粉、水分别取整。</Text>
</Disclosure>
```

实际吸水量和研磨粗细有关，第一次冲完可以再称一下成品，下一杯据此微调。
