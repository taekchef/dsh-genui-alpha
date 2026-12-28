**周二超支 40 元，周五超支 70 元。** 有记录的六天合计结余 100 元。周四没记账，整周结余还不能确定。

```dsh-live v1
@js
const rows = [
  {日期:"周一", 收入:140, 支出:80},
  {日期:"周二", 收入:100, 支出:140},
  {日期:"周三", 收入:120, 支出:120},
  {日期:"周四", 收入:null, 支出:null},
  {日期:"周五", 收入:50, 支出:120},
  {日期:"周六", 收入:190, 支出:90},
  {日期:"周日", 收入:130, 支出:80}
].map(r=>({...r,结余:r.收入===null?null:r.收入-r.支出}))
const [metric, setMetric]=useState("结余")
const at=useInspect(rows,"日期",{fallback:"周五"})
const row=at.display
@end

<Select label="对比项目" value={metric} options={["结余","收入","支出"].map(k=>({value:k,label:"每天的"+k}))} onChange={setMetric}/>

<Plot title={"每日"+metric} data={rows} x="日期" y={[metric]} unit="元" inspect={at}>
  <BarMark />
</Plot>

**{row.日期}**　{row.结余===null?"没有记录":metric!=="结余"?metric+" "+row[metric]+" 元":row.结余===0?"收支相抵":(row.结余>0?"结余 ":"超支 ")+Math.abs(row.结余)+" 元"}

<Table data={rows} columns={["日期","收入","支出","结余"]} unit="元" sortable inspect={at}/>
```

周三收支相抵，计作 0 元。等补上周四的账，用 100 元加上那天的结余，就是整周的结果。
