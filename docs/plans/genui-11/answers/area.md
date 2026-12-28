**14:00 的平均风速最高，达到 9 米/秒。** 14 点的实测范围是 5 到 14 米/秒，只看平均值会漏掉短时强风。

```dsh-live v1
@js
const rows=[
  {时刻:"08:00",最低:2,平均:3,最高:5},
  {时刻:"10:00",最低:2,平均:5,最高:7},
  {时刻:"12:00",最低:4,平均:7,最高:null},
  {时刻:"14:00",最低:5,平均:9,最高:14},
  {时刻:"16:00",最低:4,平均:6,最高:10},
  {时刻:"18:00",最低:2,平均:4,最高:7},
  {时刻:"20:00",最低:1,平均:3,最高:4}
]
const [band,showBand]=useState(true)
const at=useInspect(rows,"时刻",{fallback:"14:00"})
const r=at.display
@end

<Plot title="沿岸风速" data={rows} x="时刻" y={["平均"]} unit="米/秒" inspect={at}>
  {band ? <AreaMark lower="最低" upper="最高"/> : <AreaMark/>}
  <LineMark/>
</Plot>

<Switch label="显示最低到最高的范围" value={band} onChange={showBand}/>

**{r.时刻}**　{band ? r.最高==null ? "最高值漏记，范围未知。" : "最低 "+r.最低+"，最高 "+r.最高+" 米/秒，极差 "+(r.最高-r.最低)+" 米/秒。" : "平均 "+r.平均+" 米/秒。填色从 0 延伸到平均线。"}

<Table data={rows} columns={["时刻","最低","平均","最高"]} unit="米/秒" inspect={at} sortable/>
```

12 点漏记了最高值，因此范围带在这里断开。平均值有记录，折线可以连续画。
