# OpenBlocks 与 GenUI Live 的表达和交互

根据早期对 OpenBlocks v0.2.3 的独立核对整理。以下是样例观察和设计建议。Flash 数据来自 DSH，未拿同一模型在两套环境里盲测。[回到独立评审](Review.md) · [其他同类项目](01-prompt/Previous-opinion.md)

## 可回查的材料

| 来源 | 建议对照的内容 |
|---|---|
| [OpenBlocks v0.2.3 中文宣传片，约 20 秒](https://github.com/XiaoDuoYa/openblocks-ui/releases/download/v0.2.3/openblocks-ui-zh.mp4) · [中文介绍](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/README.zh-CN.md) · [在线演示](https://openblocks.heyxiaoduo.xyz/?lang=zh) | 预算、复习、分账、日照、配色、点云、窗边夜景，末尾为模型连接界面。看主画面何时出现、哪些文字省掉了、调完后能否直接得到判断。 |
| [预算动图](https://raw.githubusercontent.com/XiaoDuoYa/openblocks-ui/v0.2.3/docs/media/workshop-zh.gif) · [源码](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/examples/workshop.md) | 上方票价、人数、推广费与下方盈亏曲线双向联动。结论能区分还差几人、刚好回本、满座也亏。 |
| [复习动图](https://raw.githubusercontent.com/XiaoDuoYa/openblocks-ui/v0.2.3/docs/media/study-zh.gif) · [源码](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/examples/study.md) | 标题、时长、进度、策略、科目和勾选行各有层次。进度按已完成科目占用的时长计算。 |
| [折射截图](https://raw.githubusercontent.com/XiaoDuoYa/openblocks-ui/v0.2.3/docs/media/light-zh.png) · [源码](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/examples/light.md) | 直接拖光源和精调角度可以共存。介质、入射光、反射光、法线的视觉权重不同，过临界角时画面和说明一起变。 |
| [窗边星鲸动图](https://raw.githubusercontent.com/XiaoDuoYa/openblocks-ui/v0.2.3/docs/media/preview.gif) · [源码](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/examples/skyline.md) · [点云源码](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/examples/shapes.md) | 作品本身先出现。“去看星星”一次调整到夜里并关灯，鲸鱼由点群和嵌套运动构成。另一例用同一组 6,400 个点切换三种形态。 |
| [示例加载](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/demo/src/openblocks/examples.ts) · [演示站说明](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/demo/README.md) | 首页从仓库载入 12 份 Markdown/JSX，支持回放和查看源码。用户也可以自行连接不同模型。成片无法证明哪一个模型首次作答的平均水平或生成速度。 |
| [标准系统提示](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/prompts/standard.md) · [中文输入框提示及三档提示构造](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/src/prompt/index.ts#L60-L132) · [创作说明](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/skills/openblocks-generate/SKILL.md) | 区分 SDK 系统提示、浏览器扩展可见的输入框后缀和独立技能。三者不能一并当成每次的实发提示。 |
| [协议](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/docs/protocol.md) · [SDK](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/docs/api.md) · [流式用例](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/tests/core.test.mjs#L320-L341) | 同一回答共享具名值，提前操作后接上图表和最终帧。出现错误时保留已接受的有效内容。宿主通过 onState 获取数值和布尔值的快照。 |

## 从样例看组合

**一个容易误判的地方是滑杆。** 按 12 份示例源码中是否出现组件标签计，10 份用了 Slider，10 份用了 Metric，9 份 Badge，8 份 Grid，5 份 Tabs，3 份 Scene，Motion 与 PointCloud 各 1 份。其中 9 份只有一个交互围栏，预算、分账、夜景用了两个。这些只描述展示集。跨段共享确有价值，但单靠补它解释不了大部分样例的观感。比频次更有用的问题是用户在操作什么，变化后是否立即看到相关结果，两种入口是否各有用途。

**先看一整份回答如何被读。** [挂钩问题的 Flash 原答](03-history/70/answers/02B.txt)先给了正确结论，接着多段推导、举例、两句操作引导，再出现滑杆和图。用户原问题只问右移会升还是降。若主图靠前、直接拖挂钩、图上可见升高量，推导保留在后面或可展开，阅读成本可能低得多。这只是这道题的判断。对要求证明的用户，推导当然可能是主体。这里讨论的是模型原答，改动建议未经同题对照验证。

**语言与默认设计。** [dev.33 的 Live 说明](https://github.com/taekchef/dsh-genui-alpha/blob/c03853d54368dd01a40fca5d26957d8fda863e05/src/plugin/live.md)较多篇幅用于语法、属性、拖动和联动。OpenBlocks 对内容分组、同级指标、主次关系、长标签换行和动态结论给了更具体的路径。它还用 Metric large、Badge、Caption、Stack panel、Divider 等降低表达层级的成本。我们的 Value、Text、Surface、Grid 已能覆盖其中不少用途。值得检查普通写法的默认效果、模型能否发现这些用法，以及组合起来是否仍然自然。对方的亮点 PointCloud 在扩展目录里，标准提示没有列它，演示质量也不能直接归因于提示。

**规范可以具体。** 我的建议是插件把字体比例、基线、间距、圆角、材质、主题、动画、窄屏、焦点和触控反馈做精确。给模型的说明可以直接交代何时突出主结果、如何并列相关数据、怎样让结果和变化中的说明共用状态，必要时配简明可运行的写法。像最小列宽 118px、标题副标题间隔 2px 这样的数值优先做成有依据的默认值，模型可以覆盖。保留特殊构图、自由 SVG、局部表达和一句话答完的空间。不要把每道题都组织成同一张卡片。

**两种需要分别权衡的能力。**

- [当前 Live 边界](https://github.com/taekchef/dsh-genui-alpha/blob/c03853d54368dd01a40fca5d26957d8fda863e05/docs/genui-live.md)为每个片段独立 Worker，当前的 dropGroup 仅支持受限的跨段点选投放。对方 useValue 让一条回答里的多个区块凭同一个键共享值。我们同一段已经能夹叙夹议，先找出真的需要分段的情况。如果引入共享，明确绑定范围、首次赋值、流式追加、撤销、重试、编辑分支、局部失败与回传权限。不要让 HTML、私密输入或其他回答自动读到这些状态。
- 对方的 [Dots、Motion 等绘图实现](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/src/components/graphics.jsx)与 [PointCloud](https://github.com/XiaoDuoYa/openblocks-ui/blob/v0.2.3/src/components/point-cloud.tsx)把重复绘制和持续动画交给渲染层。模型仍需决定几何、取样和创意。先评估通用图元复用、关键帧、坐标、标注与交互的价值。星鲸吸引人，单个案例还不足以要求内置三维引擎。保留现有原生 SVG 路径、状态变化动画、Handle 和需要 DOM、Canvas、ECharts 时可用的独立 HTML。

## 旧实现与当前边界

- [α.2 的盈亏试算](https://github.com/taekchef/dsh-genui-alpha/blob/c03853d54368dd01a40fca5d26957d8fda863e05/examples/盈亏试算.md)在 HTML 中自行处理样式、输入和多处 DOM 更新。[Live 采购](https://github.com/taekchef/dsh-genui-alpha/blob/c03853d54368dd01a40fca5d26957d8fda863e05/examples/live/采购.md)把输入和计算放在同一段回答里。对照 OpenBlocks 工作坊时，需区分用户问题、模型首答和预置样例。代码行数无法直接换算为首帧耗时。
- [历史挂画实例](https://github.com/taekchef/dsh-genui-alpha/blob/c03853d54368dd01a40fca5d26957d8fda863e05/research/README.md)说明动态结论有可能和外层固定正文冲突。可以对照[便当原答](03-history/71/answers/04B.txt)及[手写版本](03-history/71/Lunch-handwritten.txt)，看哪个值在更新、哪段话应该跟着变。
- [直接操作和流式验证](https://github.com/taekchef/dsh-genui-alpha/blob/c03853d54368dd01a40fca5d26957d8fda863e05/docs/plans/2026-12-29-genui-versions.md)及[后续数据](02-flash/Findings.md)将拖动反馈、模型生成和渲染等待分开。单一模型的耗时变化无法直接代表所有 DSH 用户。
