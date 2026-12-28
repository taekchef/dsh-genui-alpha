const assert=require('node:assert/strict')

// The menu is the *only* content of the answer. A normal absolute popup
// has no room here and cannot extend past the sandbox frame.
exports.source=`@js
const [v,set]=useState(null)
@end

<Select label="语言" value={v} onChange={set} options={[
  {label:"简体中文",value:"zh"},
  {label:"繁體中文",value:"zh-hant",disabled:true},
  {label:"English",value:"en"},
  {label:"日本語",value:"jp"}
]}/>`

exports.exercise=async(page,f)=>{
  const box=f.getByRole('combobox',{name:'语言'})
  const menu=f.getByRole('listbox',{name:'语言'})
  const row=label=>menu.getByRole('option',{name:label,exact:true})
  const active=async label=>assert.equal(await box.getAttribute('aria-activedescendant'),await row(label).getAttribute('id'))
  const events=()=>page.evaluate(()=>statusLog.events.map(x=>x.value))
  const height=await page.locator('iframe').evaluate(el=>el.clientHeight)
  assert(height<100)
  await box.click()
  await f.locator('.ed-panel[data-side=inline]').waitFor()
  await page.waitForFunction(h=>document.querySelector('iframe').clientHeight>h+120,height)
  assert(await menu.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight))
  assert(await row('繁體中文').isDisabled())
  await box.press('Home')
  await active('简体中文')
  await box.press('ArrowDown')
  await active('English')
  await box.press('Escape')
  await menu.waitFor({state:'hidden'})
  assert.deepEqual(await events(),[])
  await page.waitForFunction(h=>document.querySelector('iframe').clientHeight===h,height)
  await box.press('e')
  await active('English')
  await box.press('Enter')
  await menu.waitFor({state:'hidden'})
  await page.waitForFunction(()=>statusLog.events.length===1)
  assert.deepEqual(await events(),['en'])
  assert(await box.evaluate(el=>el===document.activeElement))
  await box.press('Space')
  await row('English').locator('svg').waitFor()
  await box.press('End')
  await active('日本語')
  await box.press('Space')
  await menu.waitFor({state:'hidden'})
  assert.equal(await box.innerText(),'日本語')
  // Keyboard selection precedes the host's asynchronous iframe resize.
  // Wait until the subsequent pointer target is inside the new frame.
  await page.waitForFunction(h=>document.querySelector('iframe').clientHeight===h,height)
  await box.click()
  await page.waitForFunction(h=>document.querySelector('iframe').clientHeight>h+120,height)
  assert(await row('简体中文').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight))
  await row('简体中文').click()
  await page.waitForFunction(()=>statusLog.events.length===3)
  assert.deepEqual(await events(),['en','jp','zh'])
}
