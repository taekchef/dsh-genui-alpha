按 240 人、备用 8% 计算，至少需要 260 份。若每包 25 份，就要买 11 包。下方可以改备用比例，再比较包装。

```dsh-live v1
@js
const [extra, setExtra] = useState(8)
const need = Math.ceil(240 * (100 + extra) / 100)
const rows = [20, 25, 50].map(size => {
  const count = Math.ceil(need / size)
  return {每包:size, 包数:count, 合计:size*count, 富余:size*count-need}
})
const at = useInspect(rows, "每包", {fallback:25})
function Order({item}) {
  if (!item) return null
  return (
    <Row align="baseline">
      <Value size="title" unit="包">{item.包数}</Value>
      <Text>每包 {item.每包} 份，多出 {item.富余} 份</Text>
    </Row>
  )
}
@end

<Slider label="备用比例" unit="%" min={0} max={20}
        value={extra} onChange={setExtra} share="备用百分比" />

按当前比例，至少需要 **{need} 份**。

<Theme accent="teal">
  <Order item={at.display} />
  <Table data={rows} columns={["每包", "包数", "合计", "富余"]}
         title="按包装比较" inspect={at} sortable />
</Theme>
```
