**650 元以内选 F 款。** 在预算内且续航达到 8 小时的几款里，它的单耳重量最低，只有 4.6 克。E 和 F 都卖 499 元、续航都为 9 小时，图上落在同一点。

```dsh-live v1
@js
const [budget,setBudget]=useState(650)
const rows=[
  ["A",269,5,6.0],["B",339,6.5,5.4],["C",399,8,5.6],
  ["D",449,7,5.7],["E",499,9,5.2],["F",499,9,4.6],
  ["G",559,10,5.6],["H",649,8,4.9],["I",729,11,4.3]
].map(([型号,价格,续航,单耳])=>({型号,价格,续航,单耳}))
const items=rows.filter(r=>r.价格<=budget)
const best=items.filter(r=>r.续航>=8).sort((a,b)=>a.单耳-b.单耳)[0]
const at=useInspect(items,"型号",{fallback:best?best.型号:items[0].型号})
const r=at.display
@end

<Slider label="预算上限" value={budget} min={350} max={750} step={50} onChange={setBudget} unit="元"/>

<Plot title="价格（元）与续航" data={items} x="价格" xType="number" y={["续航"]} unit="小时" inspect={at}>
  <DotMark/>
</Plot>

**{r.型号} 款**　{r.价格} 元，续航 {r.续航} 小时，单耳 {r.单耳} 克。

<Text tone="accent" weight="bold">{best?"当前最轻的合格款为 "+best.型号+"，单耳 "+best.单耳+" 克。":"目前没有续航满 8 小时的款式。"}</Text>

<Table data={items} columns={["型号",{name:"价格 (元)",value:r=>r.价格},{name:"续航 (时)",value:r=>r.续航},{name:"单耳 (克)",value:r=>r.单耳}]} inspect={at} sortable/>
```

表中保留预算内的所有款式。图上数字表示同一位置的记录数，再点一次可以换到下一款。
