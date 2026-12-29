// Public Live v1 syntax. The compiler checks static names, the Worker rechecks
// all values after evaluating expressions and expanding local components.
import { presentation as svgPresentation, lettering, textPosition } from './svg.js'

// Keep the label policy at the Live layer. Sharing it with a line or
// shape has no effect there and never creates a native SVG attribute.
const presentation={...svgPresentation,adaptive:'boolean'}
const chart={
  data:'records',x:'string',y:'string[]',values:'(number|null)[]',series:'series[]',
  title:'string',alt:'string',label:'string',unit:'string',height:'positive',
  xType:'category|number|time',timeZone:'ianaZone',yDomain:'[number,number]',inspect:'Inspect'
}

export const iconNames = ["check","close","info","warning","plus","minus","arrow-left","arrow-right","reset","play","pause","chevron-down"]
const layout = {gap:'space',animate:'boolean'}
const transfer = {drag:'Key',onDrop:'(Key)=>void',label:'string',disabled:'boolean',dropGroup:'staticName'}

// Text and Value may use the same semantic color notation as a drawing.
// Resolve it at the source boundary. The renderer still accepts only textTone.
export const textTones=['body','muted','accent','danger']
export function normalizeTextColor(tag,p,check) {
  if ((tag==='Text'||tag==='Value') && Object.hasOwn(p,'color')) {
    check(!Object.hasOwn(p,'tone'))
    p.tone=p.color
    delete p.color
  }
}

export const specs = {
  Text: {family:'general', result:'inline', children:'inline',
    props:{size:'textSize', tone:'textTone', weight:'regular|medium|bold', family:'sans|serif|mono', align:'start|center|end'}},
  Value: {family:'general', result:'inline', children:'number|null',
    props:{size:'textSize', tone:'textTone', label:'string', unit:'string', digits:'int(0..20)'}},
  Heading: {family:'general', result:'block', children:'passiveInline',
    props:{level:'int(1..6)'}},
  Icon: {family:'general', result:'inline', children:'none',
    props:{name:'iconName', asset:'IconRef', label:'string', size:'positive'}},
  Image: {family:'general', result:'block', children:'none',
    props:{asset:'ImageRef!', alt:'string!'}},
  Meter: {family:'general', result:'inline', children:'none',
    props:{value:'number!', min:'number', max:'number', label:'string'}},
  Press: {family:'general', result:'inline', children:'passiveInline',
    props:{disabled:'boolean', variant:'default|primary|plain|option|tile', label:'string', selected:'boolean', onPress:'()=>void', binding:'InspectBinding'}},
  Switch: {family:'general', result:'block', children:'none',
    props:{disabled:'boolean', label:'string!', value:'boolean!', onChange:'(boolean)=>void!', share:'staticName'}},
  Slider: {family:'general', result:'block', children:'none',
    props:{disabled:'boolean', label:'string!', value:'number!', onChange:'(number)=>void!', onCommit:'(number)=>void', share:'staticName', unit:'string', min:'number', max:'number', step:'positive'}},
  Field: {family:'general', result:'block', children:'none',
    props:{disabled:'boolean', label:'string!', value:'string!', onChange:'(string)=>void!', onCommit:'(string)=>void', readOnly:'boolean', error:'string', type:'text|date|time', rows:'positiveInteger'}},
  Stack: {family:'general', result:'block', children:'document',
    props:layout},
  Row: {family:'general', result:'block', children:'document',
    props:{...layout, align:'rowAlign', justify:'start|center|end|between', wrap:'boolean', distribute:'natural|equal'}},
  Grid: {family:'general', result:'block', children:'document',
    props:{...layout, min:'positive', columns:'positiveInteger'}},
  Split: {family:'general', result:'block', children:'document',
    props:{...layout, min:'positive', ratio:'[positive,positive]'}},
  Box: {family:'general', result:'block', children:'document',
    props:{...layout, ...transfer, pad:'space', radius:'radius', fill:'paint'}},
  Surface: {family:'general', result:'block', children:'document',
    props:{...layout, ...transfer, pad:'space', radius:'radius', tone:'surface|subtle|inverse'}},
  Theme: {family:'general', result:'transparent', children:'context',
    props:{scheme:'light|dark', accent:'accent', scale:'positive', space:'positive', radius:'nonnegative'}},
  Fragment: {family:'general', result:'transparent', children:'context',
    props:{}},
  Table: {family:'general', result:'block', children:'none',
    props:{data:'records!', columns:'column[]!', title:'string', unit:'string', sortable:'boolean', inspect:'Inspect'}},
  LineChart: {family:'general', result:'block', children:'none',props:chart},
  Plot: {family:'general', result:'block', children:'marks',
    props:{...chart,xDomain:'[number,number]'}},
  Scene: {family:'general', result:'block', children:'geometry',
    props:{box:'[number,number,positive,positive]!', alt:'string!', animate:'boolean', adaptive:'boolean'}},
  // Authoring only. The guest emits an ordinary Dot or Group with a drag binding.
  Handle: {family:'scene', result:'geometry', children:'geometry',
    props:{label:'string!',value:'number|point!',onChange:'(number|point)=>void!',min:'number|point',max:'number|point',step:'positive',
      from:'point',to:'point',center:'point',radius:'positive',angles:'point'}},
  LineMark: {family:'plot', result:'mark', children:'none',
    props:{where:'(number)=>boolean', tone:'paint'}},
  DotMark: {family:'plot', result:'mark', children:'none',
    props:{where:'(number)=>boolean', tone:'paint'}},
  RuleY: {family:'plot', result:'mark', children:'none',
    props:{value:'number!', label:'string'}},
  Group: {family:'scene', result:'geometry', children:'geometry',
    props:{...presentation, ...lettering, ...transfer, at:'point', selected:'boolean', onPress:'()=>void'}},
  Line: {family:'scene', result:'geometry', children:'none',
    props:{a:'point!', b:'point!', ...presentation}},
  Polyline: {family:'scene', result:'geometry', children:'none',
    props:{points:'point[]!', ...presentation}},
  Polygon: {family:'scene', result:'geometry', children:'none',
    props:{points:'point[]!', ...presentation}},
  Rect: {family:'scene', result:'geometry', children:'none',
    props:{at:'point!', size:'[nonnegative,nonnegative]!', rx:'nonnegative', ry:'nonnegative', ...presentation}},
  Circle: {family:'scene', result:'geometry', children:'none',
    props:{at:'point!', r:'nonnegative!', ...presentation}},
  Ellipse: {family:'scene', result:'geometry', children:'none',
    props:{at:'point!', rx:'nonnegative!', ry:'nonnegative!', ...presentation}},
  Dot: {family:'scene', result:'geometry', children:'none',
    props:{at:'point!', r:'positive!', ...presentation}},
  Label: {family:'scene', result:'geometry', children:'plainText',
    props:{at:'point!', ...presentation, ...lettering, ...textPosition}},
  Path: {family:'scene', result:'geometry', children:'none',
    props:{d:'pathData!', ...presentation}},
  Checkbox: {family:'general', result:'block', children:'none',
    props:{label:'string!', value:'boolean!', onChange:'(boolean)=>void!', disabled:'boolean', presentation:'task'}},
  Select: {family:'general', result:'block', children:'none',
    props:{label:'string!', options:'{value:Choice,label:string,detail?:string,disabled?:boolean}[]!', value:'Choice|null or Choice[]!', onChange:'(Choice | Choice[])=>void!', disabled:'boolean', presentation:'menu|segments|list', searchable:'boolean', multiple:'boolean'}},
  NumberField: {family:'general', result:'block', children:'none',
    props:{label:'string!', value:'number!', min:'number', max:'number', step:'positive', unit:'string', onChange:'(number)=>void!', disabled:'boolean', readOnly:'boolean'}},
  Disclosure: {family:'general', result:'block', children:'document',
    props:{label:'string!', open:'boolean!', onChange:'(boolean)=>void!'}},
  BarMark: {family:'plot', result:'layer', children:'none',
    props:{tone:'paint', stack:'boolean'}},
  RangeSlider: {family:'general', result:'block', children:'none',
    props:{label:'string!', value:'[number,number]!', min:'number!', max:'number!', step:'positive', unit:'string', disabled:'boolean', onChange:'([number,number])=>void!'}},
  AreaMark: {family:'plot', result:'mark', children:'none',
    props:{lower:'string', upper:'string'}},
  IntervalMark: {family:'plot', result:'mark', children:'none',
    props:{start:'string!', end:'string!', row:'string!', label:'string', rows:'string[]', format:'day|minuteOfDay|number'}},
  Viewport: {family:'behavior', result:'block', children:'oneScene',
    props:{pan:'boolean', zoom:'boolean'}},
}

// Markdown nodes are renderer internals, never accepted as JSX tags.
const markdown = {
  Formula:{display:'boolean'}, MarkdownTable:{}, MarkdownRow:{}, MarkdownCell:{header:'boolean',align:'left|center|right'},
  Paragraph:{}, Bold:{}, Emphasis:{}, Code:{}, Break:{}, List:{ordered:'boolean', start:'number'},
  Item:{}, Quote:{}, Rule:{}, CodeBlock:{}
}
export const props = {
  ...Object.fromEntries(Object.entries(specs).map(([name,spec])=>[name,spec.props])),
  ...markdown
}
export const tags = Object.keys(props)
// A binding names one record. Tables and charts instead inspect a whole data set.
export const inspectsItem = tag => tag==='Press' || specs[tag]?.family==='scene'

// Null parent denotes the document, null child denotes a text/number leaf.
// Transparent groups delegate their children to the enclosing context.
const inline = new Set(['Bold','Emphasis','Break','Code','Formula'])
export const inlineTag = tag => specs[tag]?.result==='inline' || inline.has(tag)
const containers = {
  Formula:'plainText', MarkdownCell:'inline',
  Paragraph:'inline', Bold:'inline', Emphasis:'inline', Code:'plainText', Break:'none',
  List:'items', Item:'document', Quote:'document', Rule:'none', CodeBlock:'plainText'
}
export function allowsChild(parent,tag) {
  if (parent==='MarkdownTable' || tag==='MarkdownRow') return parent==='MarkdownTable' && tag==='MarkdownRow'
  if (parent==='MarkdownRow' || tag==='MarkdownCell') return parent==='MarkdownRow' && tag==='MarkdownCell'
  const slot=parent==null ? 'document' : specs[parent]?.children ?? containers[parent]
  if (slot==='none') return false
  if (tag==null) return !['items','marks','geometry','oneScene'].includes(slot)
  // Plot consumes layer descriptors directly, Value consumes one scalar.
  // Neither has a visual child that a nested theme could style.
  if (tag==='Theme' && (slot==='marks'||slot==='number|null')) return false
  if (specs[tag]?.result==='transparent' || slot==='context') return true
  // A single button can lay out its label. Its entire subtree must remain
  // passive, including components that expand after compilation.
  if (parent==='Press' && (tag==='Stack' || tag==='Row')) return true
  switch (slot) {
    case 'items': return tag==='Item'
    case 'plainText': case 'number|null': return false
    case 'marks': return specs[tag]?.family==='plot'
    case 'geometry': return specs[tag]?.family==='scene'
    case 'oneScene': return tag==='Scene'
    case 'inline': case 'passiveInline':
      return (slot!=='passiveInline' || tag!=='Press') && inlineTag(tag)
    case 'document': return tag!=='Item' && !['plot','scene'].includes(specs[tag]?.family)
    default: return false
  }
}
