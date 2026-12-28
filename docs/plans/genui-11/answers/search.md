**够，原清单合计 96 元。** A5 蓝晒纸 35 元，显影液 33 元，加上 28 元的 A5 木框，还剩 4 元。

```dsh-live v1
@js
const goods = [
  {id:"p5",name:"蓝晒纸",size:"A5",price:35},
  {id:"p4",name:"蓝晒纸",size:"A4",price:58},
  {id:"liq",name:"显影液",size:"100 mL",price:33},
  {id:"f5",name:"木框",size:"A5",price:28},
  {id:"f4",name:"木框",size:"A4",price:42},
  {id:"tape",name:"纸胶带",size:"窄版",price:8},
  {id:"clip",name:"晒图夹",size:"4 只",price:12}
]
const [ids,setIds]=useState(["p5","liq","f5"])
const items=goods.filter(g=>ids.includes(g.id))
const total=items.reduce((s,g)=>s+g.price,0)
const mismatch=(ids.includes("f5")&&!ids.includes("p5"))||(ids.includes("f4")&&!ids.includes("p4"))
const options=goods.map(g=>({value:g.id,label:g.name,detail:g.size+" · "+g.price+" 元"}))
@end

<Select label="材料清单" options={options} searchable multiple value={ids} onChange={setIds}/>

<Surface tone="subtle">
  <Row justify="between" align="baseline">
    <Value size="display" unit="元">{total}</Value>
    <Text weight="bold" tone={total>100?"danger":"accent"}>{total>100?"超出 "+(total-100)+" 元":"还剩 "+(100-total)+" 元"}</Text>
  </Row>
  <Meter value={Math.min(100,total)} max={100} label="100 元预算已用金额"/>
</Surface>

{mismatch?"有木框没配到同尺寸的纸，请核对规格。":items.length===0?"清单是空的，可以搜索名称或规格添加材料。":"每个规格按一份计算，合计 "+items.length+" 份。"}
```

如果希望多试几张，建议先买纸和显影液，等选好成片再配框。
