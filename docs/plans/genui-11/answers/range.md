按原来每晚 180 到 300 元的预算，有 **3 家**符合。按到车站的步行时间选，我会住 **青石客栈**，每晚 260 元，走 5 分钟就到。

```dsh-live v1
@js
const [price,setPrice]=useState([180,300])
const [lo,hi]=price
const hotels=[
  {客栈:"杉林小院",每晚:160,步行:16},
  {客栈:"河湾旅舍",每晚:220,步行:12},
  {客栈:"青石客栈",每晚:260,步行:5},
  {客栈:"天台旅店",每晚:300,步行:9},
  {客栈:"桥头公寓",每晚:380,步行:3}
]
const matches=hotels.filter(h=>h.每晚>=lo&&h.每晚<=hi).sort((a,b)=>a.步行-b.步行)
const best=matches[0]
@end

<Surface tone="subtle">
  <RangeSlider label="每晚预算" min={100} max={400} step={10} unit="元"
    value={price} onChange={setPrice}/>
  <Grid min={248}>
    <NumberField label="最低价" min={100} max={hi} step={10} unit="元"
      value={lo} onChange={v=>setPrice([v,hi])}/>
    <NumberField label="最高价" min={lo} max={400} step={10} unit="元"
      value={hi} onChange={v=>setPrice([lo,v])}/>
  </Grid>
</Surface>

<Row justify="between" align="center">
  <Text weight="bold">{matches.length} 家符合预算</Text>
  <Press variant="plain" onPress={()=>setPrice([100,400])}>查看全部 5 家</Press>
</Row>

<Table data={matches} columns={["客栈",{name:"每晚（元）",value:r=>r.每晚},{name:"步行（分）",value:r=>r.步行}]}/>

{best ? best.客栈+" 离车站最近，步行 "+best.步行+" 分钟。住两晚合计 "+best.每晚*2+" 元。" : "这个区间内没有客栈，试试把价格范围放宽。"}
```

房价和距离是示例数据，筛选时包含上下限。
