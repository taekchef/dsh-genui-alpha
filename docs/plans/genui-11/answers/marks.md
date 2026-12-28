```dsh-live v1
@js
const [mode,setMode] = useState(0)
const [show,setShow] = useState(true)
const vals=[[18,21,28,31,26,25,20],[18,null,28,31,null,25,20],[22,22,22,22,22,22,22],[],[null,null,null,null,null,null,null]][mode]
const rows = vals.map((v,i)=>({时刻:String(8+i*2).padStart(2,"0")+":00",室温:v}))
const at = useInspect(rows,"时刻",{fallback:"14:00"})
@end

## 一条曲线加一条参考线

<Select label="数据状态" value={mode} onChange={setMode} options={["完整记录","两处缺测","数值相同","空集合","全部缺测"].map((k,i)=>({label:k,value:i}))}/>

<Plot title="室内温度" x="时刻" y={["室温"]} data={rows} unit="℃" inspect={at}>
  <LineMark/>
  {show && <RuleY value={26} label="26 ℃"/>}
  {show && <DotMark where={v=>v>26} tone="danger"/>}
</Plot>

<Switch label="标出超过 26 ℃ 的点" value={show} onChange={setShow}/>

<Table data={rows} columns={["时刻","室温"]} unit="℃" sortable inspect={at}/>
```
