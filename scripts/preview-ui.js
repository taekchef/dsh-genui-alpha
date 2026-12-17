import { mountFrame } from '../src/client/frame.js'
const main = document.querySelector('main')
const pick = document.querySelector('select')
const code = document.querySelector('pre')
const cases = VIEWS
const states = new Map()
let active = []
for (const demo of cases) pick.add(new Option(demo.name))
function render() {
  for (const instance of active) instance.dispose()
  main.replaceChildren()
  states.clear()
  code.textContent = ''
  const example = cases[pick.selectedIndex]
  const question = document.querySelector('#question')
  question.hidden = !example.question
  question.firstChild.textContent = example.question ?? ''
  active = example.views.map((html, i)=>{
    const section = document.createElement('section')
    main.append(section)
    return mountFrame(section, html, raw=>{
      if (raw) states.set(i, JSON.parse(raw))
      else states.delete(i)
      code.textContent = states.size ? JSON.stringify([...states.values()],null,2) : ''
    }, message=>{
      const error = document.createElement('p')
      error.role = 'alert'
      error.textContent = message
      section.append(error)
    },async()=>CHARTS)
  })
}
pick.onchange = render
document.querySelector('#reset').onclick = render
document.querySelector('#width').onclick = function() {
  this.textContent = main.classList.toggle('narrow') ? '宽屏' : '窄屏'
  document.querySelector('#question').classList.toggle('narrow',main.classList.contains('narrow'))
}
document.querySelector('#mode').onclick = function() {
  this.textContent = document.documentElement.classList.toggle('dark') ? '浅色' : '深色'
  for (const instance of active) instance.theme()
}
render()
