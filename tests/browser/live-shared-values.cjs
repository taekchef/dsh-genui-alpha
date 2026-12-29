const assert=require('node:assert/strict')
exports.source=`@js
const [total,set]=useState(false)
const [count,take]=useState(1)
const [point,move]=useState([1.25,3.5])
@end
<Select label="口径" options={[{label:"实付",value:false},{label:"含税",value:true}]} value={total} onChange={set}/>

<Select label="金额" presentation="segments" options={[{label:"含税",value:true},{label:"实付",value:false}]} value={total} onChange={set}/>

<Switch label="计税" value={total} onChange={set}/>

<Select label="份数" options={[1,2,{value:3,label:"满额",disabled:true}]} value={count} onChange={take}/>

<Table data={[{cost:total?11:10,n:count}]} columns={[{name:"cost",unit:"元"},{key:"n",unit:"件"}]}/>

<Scene alt="坐标" viewBox="0 0 200 40">
  <Handle label="点" value={point} onChange={move} min={[0,0]} max={[5,5]} from={[0,40]} to={[200,0]}/>
</Scene>

<LineChart data={[2,4,null,8]}/>`
exports.exercise=async(page,f)=>{
  const menu=f.getByRole('combobox',{name:'口径'})
  const qty=f.getByRole('combobox',{name:'份数'})
  const checked=f.getByRole('switch',{name:'计税'})
  const paid=f.getByRole('radio',{name:'实付'})
  assert(await paid.isChecked())
  await menu.click();await f.getByRole('option',{name:'含税'}).click()
  await f.getByRole('switch',{name:'计税',checked:true}).waitFor()
  await paid.click()
  await menu.getByText('实付').waitFor()
  assert.equal(await checked.isChecked(),false)
  await qty.click();await f.getByRole('option',{name:'2'}).click()
  await f.getByRole('cell',{name:'2',exact:true}).waitFor()
  const ev=await page.evaluate(()=>statusLog.events.map(e=>e.value))
  assert.deepEqual(ev,[true,false,2])
}
