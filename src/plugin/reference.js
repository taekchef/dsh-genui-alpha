// DSH already has a skill lookup. Keep optional signatures off the normal
// answering path and derive them from this build's actual component catalogue.
import {iconNames,specs} from '../live/catalog.js'
import {svgTags} from '../live/svg.js'

export function reference() {
  const signatures=Object.entries(specs)
    .filter(([name,s])=>name!=='Image' && (s.family!=='scene' || name==='Handle'))
    .map(([name,{props}])=>{
      const fields=Object.entries(props)
        .filter(([k])=>!['binding','asset','share'].includes(k))
        .map(([k,v])=>k+'='+(k==='y' && v==='string[]' ? 'string|string[]' : v.replace(/!$/,'')))
      if(name==='Value')fields.unshift('value=number|string|null')
      if(name==='Scene')fields.unshift('viewBox=string')
      return name+'('+fields.join(', ')+')'
    })
  return {
    name:'genui-reference',
    source:'runtime',
    description:'核对当前 GenUI 的组件参数与事件签名、Plot 图层、SVG 图元和数据绑定接口。',
    invocation:{modelInvocable:true,userInvocable:false},
    content:[
      'GenUI v1 内置接口。仅供查参数，各项是可用写法，具体组合由数据决定。',
      '顶层 @js 到 @end 是 JS 声明，后文可继续声明。普通内容和 JSX 直接放在声明外。useState 返回 [值,设置函数]。onChange 直接接收值。Checkbox 和 Disclosure 可省略状态与回调。',
      'Table 用记录数组和 columns 字段名数组。LineChart 或 Plot 任选 values 数组、series=[{name,values}] 或 data 记录数组配 x、y 字段名，y 可为字段名数组。Plot 子层从父级取数，RuleX、RuleY 的 value 为数值，LineMark、DotMark 的 where 逐个筛选数值。IntervalMark 的 row、start、end 是字段名，叠加 DotMark 时按 x 字段的数值筛选，默认取 end。',
      'useInspect(data,"id") 返回联动对象。表或图传 inspect={at}，单个对象传 {...at.bind(id)}。键唯一，at.display 为记录或 null。',
      'Scene 的 viewBox 是 SVG 坐标范围。Handle 在画布内传 label、value 与 onChange。point 为 [x,y]。同图引用用 #id 或 url(#id)。g 的 onPress 接收点击，label 是可访问名称。',
      'SVG 语法 '+Object.keys(svgTags).join(' '),
      'Icon name '+iconNames.join(' '),
      ...signatures
    ].join('\n')
  }
}
