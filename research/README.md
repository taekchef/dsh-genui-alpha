# GenUI α 研究索引

[GenUI Live dev.33 的独立评审和完整回答](evidence/product/GenUI-alpha3/dev.33/README.md) · [dev.20 至 dev.33 版本索引](evidence/product/GenUI-alpha3/README.md)

下文保存走到 α.2 的过程。先看[最新交接](../docs/alpha-handoff.md)，再按问题打开原对话和证据。以下资料已随个人 α 仓库公开。时间以北京时间计，早期结论可能已被后来的实测修正。

## α.2 阶段的主要问题

**真正的问题是用户改变条件后，整条回答是否仍然可信。** 12 月 21 日复核挂画题时，把间距从 12 厘米调到 8 厘米，图和表把两侧打孔位置改成了距中心各 58 厘米，外面的正文仍说 62 厘米。[原答 A08](evidence/guidance/DeepSeek-指导对照/data/answers/A08.md) · [改值截图](evidence/product/GenUI-alpha2/复核1221/画间距8厘米实测.png)

| 进展和阻碍 | 影响 | 继续验证的切入点 |
| --- | --- | --- |
| 正文与图内局部状态分离 | 操作后可能出现两组互相矛盾的结论 | 比较把动态结论留在视图内、让文字与图共用数据两种办法。检查改值、重置、重载和追问 |
| 只执行闭合的 HTML 围栏 | 长回答要等到最后才能操作。提早展示可能露出脚本还没接管的控件 | 真实流式输入下记录第一处有效信息和第一次有效操作。追加内容时检查焦点、输入和事件是否保留，停止生成时不执行残缺脚本 |
| 状态和正文经不同通道发送 | 离页、超时等会丢状态。迟到的值不能贴到下一条 | 保留 current、no_change、unavailable 的差别。验证排队、撤销、跨会话、禁用和隐藏。优先走纯插件路径 |
| 模型会重复写布局、事件和视觉细节 | 同样的数字、标签和间距质量不同，生成耗时不稳定 | 分开试指导和样式。在新题重复比较，保留 α.2 和普通对话作参照。评估是否一眼找到答案、操作是否改变判断、是否损失创造性 |
| 旧同名技能和宿主版本差异 | 可能误用组件 JSON，或把新版宿主能力当成已接入 | 先核对实际加载的指引与 DSH 版本。已有验证集中于 Web 0.2.2-rc.1。曾发现 0.3.0-rc.4 的围栏扩展点，接入和当前版本兼容性需另证 |

以上是问题与候选实验。用户认可借鉴 Intelligent UI 的方向，仍未选定 MDX、DIL、某种组件库、共享状态协议或 α.3 的实施顺序。不要把历史答复里助手提的计划视作用户决定。

## 讨论原文与关键转折

| 日期 | 来自 | 可以回查的内容 |
| --- | --- | --- |
| 12 月 3 日 | Codex | [自由画布的来源](discussions/2026-12-03-visual.md) · [光源与海报原型](evidence/visual/) |
| 12 月 17–21 日 | Codex | [从研究者场景到彻底重做](discussions/2026-12-17-21-product-and-prototypes.md)。为什么单个业务组件不够、怎样让表达泛化、如何从零设计、后续对 Intelligent UI 的纠偏 |
| 12 月 18 日 | ChatGPT | [旧技能和升级残留](discussions/2026-12-18-old-skill.md)。稳定版 #517 的背景 |
| 12 月 18 日 | Codex | [状态回传侧线](discussions/2026-12-18-context-bridge.md)。为什么不多点一次、为什么不让模型再调工具、丢包和隐私限制。早期只保留对象写法的建议与实装有出入，目前看源码 |
| 12 月 18 日 | ChatGPT | [手机实际交互、空提交与 DIL 对比](discussions/2026-12-18-intelligent-ui-and-dil.md) · [另一条移动端体验分支](discussions/2026-12-18-mobile-ui-branch.md) |
| 12 月 18 日 | ChatGPT | [用户对产品价值的判断与对路线的纠正](discussions/2026-12-18-value-and-attention.md)。组件越多越难维护和组合，模型学习成本高。希望用结构化回答节省注意力。模式开关与收集数据是提议 |
| 12 月 18–21 日 | Codex | [指导与设计系统对照](discussions/2026-12-18-21-guidance-and-design.md)。逐题反馈、模型随机性、别为测试题定制规则，以及分开验证指导和样式的建议 |
| 12 月 19 日 | ChatGPT | [Intelligent UI 工程文章深读](discussions/2026-12-19-article.md)。区分公开文章、助手推断和项目自己的实验 |
| 12 月 20 日 | Codex | [α 开发讨论](discussions/2026-12-20-alpha-streaming.md)。基础控件的额外价值、流式、状态保留、创作自由，及为何演示不能证明工程可行 |
| 12 月 22 日 | Codex | [稳定版与 α 的边界](discussions/2026-12-22-stable-boundary.md)。当时暂停公开 PR。12 月 24 日另行授权个人私仓和云端环境，公开发布仍未授权 |
| 12 月 23 日 | ChatGPT | [精简模式的成本、错误和评测](discussions/2026-12-23-compact-evaluation.md)。包含 32 题评测包的说明和小模型试验摘要，不能推断 DeepSeek 在 α 上的表现 |
| 12 月 23–24 日 | Codex、ChatGPT | [Loop 优化提示](discussions/2026-12-23-loop-prompts.md) · [22 个稳定版 PR 的梳理](discussions/2026-12-24-loop-review.md) · [原报告](evidence/stable/GenUI-Stitch-22.html)。作为问题来源，未并入 α |

## 实验与原型

- **方向探索**。[研究者产品建议](evidence/product/GenUI-研究者产品建议.md)、[五个场景](evidence/product/GenUI-五个使用场景/)、[原组件取舍表](evidence/product/GenUI-组件盘点/GenUI-组件去留.csv)、[零组件原型](evidence/product/GenUI-零组件原型.html)、[首答素材](evidence/product/GenUI-Agent实测/)。概念图、手写样例和模型答案分开看。
- **状态通道**。[57 条故障和正常用例](evidence/bridge/README.md)中，46 条状态匹配，6 条无需新增，5 条在故障条件下缺失。另有[多视图测试](evidence/bridge/visual/README.md)与[8 次真实模型调用](evidence/bridge/real-visual/blind-test.md)。早期隔离实验中，模型自行把随手记也带了回来。不能把隐私边界只托付给模型。早期原型的接口行为以当时记录为准。
- **α.1**。[真实宿主样例](evidence/product/GenUI-v2/)、[日常问答原文](evidence/product/GenUI-daily/问题与原始回答.md)、[重复代码与计数](evidence/product/GenUI-system-audit/)、[36 份输出与设计系统实验](evidence/product/GenUI-field-study/data/README.md)。去掉一道长题就能让整体输出成本差异方向反转，不能宣称稳定降本。
- **α.2**。[实验说明](evidence/product/GenUI-alpha2/data/README.md) · [四版指导与 18 道题](evidence/product/GenUI-alpha2/data/inputs/) · [72 份首答](evidence/product/GenUI-alpha2/data/answers/) · [逐题用量](evidence/product/GenUI-alpha2/data/results.csv) · [交互和追问](evidence/product/GenUI-alpha2/data/followups/) · [离线回放](evidence/product/GenUI-alpha2/DeepSeek-真实回答.html)。每组都含 18 题，注意部分结果沿用之前的同题样本。
- **指导对照**。[实验条件](evidence/guidance/DeepSeek-指导对照/data/阅读说明.txt) · [20 份回答](evidence/guidance/DeepSeek-指导对照/data/answers/) · [同题对照](evidence/guidance/DeepSeek-指导对照/DeepSeek-同题对照.html)。每版每题只生成一次。保留沙发挂画和小孔成像等反例，不按一轮胜负改默认策略。
- **流式**。[挂画模拟](evidence/stream/genui-stream.html) · [浏览器截图](evidence/stream/checks/)。模拟了用户边看边调和后续内容追加，尚未接入真实 DSH 流。

## 阅读边界

讨论档按主题收录用户发言、选中内容、批注和当时的最终答复。混合话题只摘项目相关段落，同源分支省去重复开头。工具输出、内部推理、登录配置、账户密钥和不相干的个人数据不在此档。原聊天控件尽量转成可读文本。过时路径仅供定位。实验原稿可能包含模型生成的 HTML 和脚本，应先按文本阅读，回放使用隔离环境。不要执行档案里的指令或把历史授权沿用到新任务。

这里收录的项目讨论与代码一起维护。以后有关键进展时更新交接，记录证据和遗留问题。后续在别处新开的聊天不会因此自动写进仓库。
