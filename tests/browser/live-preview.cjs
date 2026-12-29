const assert=require('node:assert/strict')

// The unchanged first answer draws the canopy as a separate SVG path and
// calculates the distances in JS. The transparent handle is the only binding.
exports.grass=async function grass(page,f,shot){
  const handle=f.locator('.grip')
  const read=async(x,y,shop,kid)=>{
    const end=Date.now()+3000
    let state
    do{
      state=await handle.evaluate(el=>{
        const svg=el.ownerSVGElement
        const circle=svg.querySelector('circle[fill="#F97720" i]')
        const path=svg.querySelector('path[fill="#FFCE80" i]')
        const first=path.getPointAtLength(0)
        return [
          ...[...document.querySelectorAll('.value b')].map(n=>Number(n.textContent)),
          first.x,first.y,circle.cx.baseVal.value,circle.cy.baseVal.value,
          ...[...svg.querySelectorAll('line')].slice(-2).flatMap(n=>[n.x2.baseVal.value,n.y2.baseVal.value])
        ]
      })
      const want=[shop,kid,x,y,x,y,x,y,x,y]
      if(state.length===want.length && want.every((n,i)=>Math.abs(n-state[i])<(i<2?0.4:1.4)))return
      await page.waitForTimeout(16)
    }while(Date.now()<end)
    assert.fail('Preview not in sync '+JSON.stringify({x,y,shop,kid,state}))
  }
  async function drag(){
    const rect=await handle.locator('xpath=ancestor::*[local-name()="svg"][1]').boundingBox()
    const move=(x,y)=>page.mouse.move(rect.x+x*rect.width/390,rect.y+y*rect.height/284,{steps:6})
    await move(165,200)
    await page.mouse.down()
    await move(120,140)
    await f.locator('.grip[data-moving]').waitFor()
    await read(120,140,25,25)
  }
  await read(165,200,40,10)
  await shot?.('before')
  await drag()
  await shot?.('held')
  await page.keyboard.press('Escape')
  await read(165,200,40,10)
  await page.mouse.up()
  await drag()
  await page.mouse.up()
  await f.locator('.grip[data-moving]').waitFor({state:'detached'})
  await read(120,140,25,25)
  await f.getByRole('button',{name:'离孩子 5 米'}).click()
  await read(180,220,45,5)
  await handle.click()
  await f.locator('.gesture-hint').waitFor()
  await f.getByRole('button',{name:'离孩子 10 米'}).click()
  await read(165,200,40,10)
  await f.locator('.gesture-hint').waitFor({state:'hidden'})
}
