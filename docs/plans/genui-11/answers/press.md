```dsh-live v1
@js
const [mode, setMode]=useState("步行")
const [avoid,setAvoid]=useState(true)
const [lit,setLit]=useState(false)
const [dist,setDist]=useState(true)
const [route,setRoute]=useState(2)
const [applied,apply]=useState("")
const clear=()=>{setMode("步行");setAvoid(true);setLit(false);setDist(true);setRoute(2);apply("")}
const summary = ["南门","东门","西门"][route]+"出发，"+mode+(avoid?"，避开楼梯":"")+(lit?"，优先照明路段":"")
@end

## 设置一条路线

<Select presentation="segments" label="出行方式" options={["步行","骑行","公交"].map(k=>({label:k,value:k}))} value={mode} onChange={setMode}/>

<Select label="起点" value={route} onChange={setRoute} options={["南门","东门","西门","北门（施工）"].map((k,i)=>({label:k,value:i,disabled:i===3}))}/>

<Stack gap={0}>
  <Checkbox label="避开楼梯" value={avoid} onChange={setAvoid}/>
  <Checkbox label="优先有照明的路段" value={lit} onChange={setLit}/>
  <Switch label="显示路程" value={dist} onChange={setDist}/>
</Stack>

{summary}。{dist?"示例路程 "+[1.8,2.2,2.6][route]+" 公里。":""}

<Row gap="sm">
  <Press variant="primary" onPress={()=>apply(summary)}>确认路线</Press>
  <Press onPress={clear}><Icon name="reset"/> 重置</Press>
  <Press variant="plain" disabled={!applied} onPress={()=>apply("")}>撤销确认</Press>
</Row>

{applied?"已确认　"+applied+"。":"还没有确认路线。"}

### 快捷操作

<Row gap="sm">
  <Press variant="option" selected={route===0} onPress={()=>setRoute(0)}>从南门走</Press>
  <Press variant="tile" selected={route===1} onPress={()=>setRoute(1)}>从东门走</Press>
</Row>
```
