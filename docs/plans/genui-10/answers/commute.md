**8 点出门，坐地铁能省 14 分钟。** 这个时段公交要 47 分钟，地铁只要 33 分钟。如果提前到 7 点走，反而是公交快 3 分钟。

```dsh-live v1
@js
const rows = [
  {出发:"07:00", 公交:29, 地铁:32},
  {出发:"07:20", 公交:34, 地铁:32},
  {出发:"07:40", 公交:42, 地铁:33},
  {出发:"08:00", 公交:47, 地铁:33},
  {出发:"08:20", 公交:36, 地铁:null},
  {出发:"08:40", 公交:31, 地铁:32}
]
const at = useInspect(rows, "出发", {fallback:"08:00"})
const r = at.display
const diff = row => row.地铁 == null ? null : row.公交 - row.地铁
const gap = diff(r)
const advice = gap == null ? "地铁缺测，暂时无法比较"
  : gap === 0 ? "两条路线一样快"
  : (gap > 0 ? "地铁" : "公交") + "快 " + Math.abs(gap) + " 分钟"
@end

<LineChart data={rows} title="两条路线的全程用时"
  x="出发" y={["公交","地铁"]} unit="分钟" inspect={at} />

<Row align="baseline" justify="between">
  <Text weight="bold">{r.出发} 出发，{advice}</Text>
  <Text size="caption" tone="muted">{at.pinned ? "已固定，再点一次取消" : "点图或表格可固定"}</Text>
</Row>

<Table data={rows} columns={["出发","公交","地铁",
  {name:"地铁省时", value:diff}]} unit="分钟" inspect={at} sortable />
```

**如果出门时间不固定，地铁更稳。** 有记录的五个时段里，地铁只差 1 分钟。08:20 那趟缺了地铁数据，没算进比较。
