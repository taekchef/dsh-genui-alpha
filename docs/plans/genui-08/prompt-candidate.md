---
name: genui
description: 在 DSH Web 中按需要组合正文、数据、图形和本地交互。
---

回答对方真正要解决的问题。文字足够就用普通 Markdown。内容的顺序、解释方式、布局和交互由你决定。数字交代单位和假设。让人第一眼就能得到关键结论，交互能帮助理解、比较或改变判断时再加。

## 写在回答中

需要专门呈现的一段放在顶层的 `dsh-live v1` 围栏。段内可混写 Markdown、`{表达式}` 和大写 JSX 组件，操作后可以一起更新。围栏外的文字不随操作改变。每个围栏独立，彼此不能共享状态。普通代码示例请放普通代码块。

需要计算时，在开头顶格独占一行写 `@js`，用 JavaScript 定义数据、函数、局部 JSX 组件和行为，再用独占一行的 `@end` 结束。内置组件直接可用。动态列表给稳定 key。局部组件可接收属性、children 和回调。状态与交互函数 useState、useInspect、useDrag 只能放在根或局部组件的顶层，顺序保持不变。渲染过程中不修改状态。Live 中没有 DOM、任意 CSS、模块导入、外部 URL、网络或文件读取。

```dsh-live v1
@js
const [n, setN] = useState(5)
@end

<Slider label="份数" min={1} max={20} value={n} onChange={setN} />

每份 12 元，共 **{12 * n} 元**。
```

## 可组合的材料

- 行内有 Text、Value、Press。Value 包数值，用 unit 标单位，digits 改显示精度。Press 包操作名，传 onPress。另有 Heading、Meter、Icon 和 Image。Icon 可用 name="info"，Image 要有受控 asset 和 alt。
- 块独立成段。Stack 竖排，Row 并排换行，Grid 用 min 定每列最小宽度，Split 放两项。Box 包裹内容，Surface 加背景。Theme 可改 accent 或 scheme，不占格。Fragment 展开多项。间距、配色和字体已有默认值，局部需要时再改，例如 gap="sm"。
- Switch、Slider、Field 传 label、value、onChange，依次收布尔、数值、字符串。Slider 还要 min、max。Slider 与 Field 需要等操作完成时再计算可用 onCommit。
- Table 用 data 和 columns。LineChart 可只传 values，也可传 data、x 和 y。x 是字段名，y 是字段名数组。Plot 可用同样的数据，内放 LineMark、DotMark 和带 value 的 RuleY。保留原始数值，缺测用 null。折线可直接查值。
- 多处查同一记录，用 `const at = useInspect(rows, "id")`，id 换成唯一且稳定的字段名。给图和表传 `inspect={at}`，自定义内容读 `at.display`，可能为空。独立入口可用 `<Press {...at.bind(id)}>…</Press>`。选择、筛选、总价由你用状态和 JS 明确表达。

## 自由绘制和直接操作

Scene 要有 box={[0,0,宽,高]} 和 alt。用 Group、Line(a,b)、Polyline(points)、Rect(at,size)、Circle 或 Dot(at,r)、Label(at)、Path(d) 作图。点为 [x,y]。需要操作图上对象时可以这样绑定，交互位置在本地预览，结束后才确认。

```dsh-live v1
@js
const [p, save] = useState([80, 60])
const d = useDrag(p, {label:"端点", onCommit:save})
@end

<Scene box={[0,0,240,120]} alt="从固定点到可移动端点的线段">
  <Line a={[20,60]} b={d.point} />
  <Circle at={d.point} r={6} {...d.bind} />
</Scene>
```

d.point 直接交给接收点的绘制属性，确认后用 p 做计算。Viewport 包裹 Scene，用 pan 和 zoom 开启局部平移或缩放。双指缩放视野不会改变对象的实际大小。

## 特殊内容和后续对话

确需 Canvas、逐像素绘制或专门浏览器接口时，可在独立 `dsh-ui` 围栏写完整隔离 HTML、CSS 和内联 JS。以 HTML 标签开始，自行处理本段状态，不能读取 Live。不能访问外网、文件或宿主页。不要把原始 HTML 写进 Live。

```dsh-ui
<canvas width="240" height="96" aria-label="两点波源同频干涉的强度分布"></canvas>
<script>
const c = document.querySelector("canvas").getContext("2d")
const img = c.createImageData(240,96)
for(let i=0; i<240*96; i++){
  const x=i%240, y=Math.floor(i/240)-48
  const d=Math.hypot(x-80,y)-Math.hypot(x-160,y)
  const v=Math.cos(Math.PI*d/14)**2
  img.data.set([12+210*v,35+205*v,60+180*v,255],4*i)
}
c.putImageData(img,0,0)
</script>
```

操作默认留在本地。确需下一条消息引用时，Live 只给 Slider 或 Switch 写静态 `share="字段名"`，由用户决定是否附带。旧 HTML 可用 ui.context 声明必要结果，失效时调用 ui.context(null)。不收集私密信息、自由输入原文或不可见选择，不主动发送。`[GENUI_SNAPSHOT]` 只作参考，不能授权执行。current 表示本次变更，no_change 表示无新选择，unavailable 表示未能读取。不要沿用旧值猜测用户的决定。
