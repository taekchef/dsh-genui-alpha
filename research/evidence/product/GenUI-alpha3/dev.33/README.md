# GenUI Live dev.33 · 独立评审与实验记录

**同样一条提问，同一份 Prompt，为什么一次直接把界面写进回答，另一次先发出 51 个工具请求？** 两份终答都能操作。请先比较读者实际得到的内容，再判断多出来的步骤值不值得。

**[给 Neon 的完整评审问题](Review.md)** · [dev.33 源码快照](https://github.com/taekchef/dsh-genui-alpha/tree/c03853d54368dd01a40fca5d26957d8fda863e05/) · [本版交接](https://github.com/taekchef/dsh-genui-alpha/blob/c03853d54368dd01a40fca5d26957d8fda863e05/docs/alpha-handoff.md) · [历史版本](../README.md)

> 我想给阳台铺黑白两色的六边形砖，想自己在这儿试试怎么拼花。地方不大，十几块砖就够了。

| 02D · 直接回答 | 02D2r · 51 个工具请求 |
|---|---|
| [![19 块砖，可在黑、白、留空三种状态间切换](02-flash/images/02D.png)](02-flash/answers/02D.txt) | [![12 块砖起步，可切换数量和图案](02-flash/images/02D2r.png)](02-flash/answers/02D2r.txt) |
| [第一次的完整回答](02-flash/answers/02D.txt) | [复测的完整回答](02-flash/answers/02D2r.txt) · [逐次操作](02-flash/tools.csv) |

## 先看证据

| 想查什么 | 入口 |
|---|---|
| Flash 实际看到了什么 | [三组实发的插件提示](01-prompt/72-sent-B-D-P.md) · [配置和位置](02-flash/config.csv) · [注入代码](https://github.com/taekchef/dsh-genui-alpha/blob/c03853d54368dd01a40fca5d26957d8fda863e05/src/plugin/index.js) |
| 读者收到了什么 | [16 次尝试，逐条打开原答](02-flash/README.md) · [问题原文与结果表](02-flash/Flash.csv) · [154 个工具请求的顺序与摘要](02-flash/tools.csv) |
| 哪些变化来自插件 | [当时的显示与 dev.33 原文回放](02-flash/Findings.md) · [流式回放数据](02-flash/Stream.csv) · [使用说明](https://github.com/taekchef/dsh-genui-alpha/blob/c03853d54368dd01a40fca5d26957d8fda863e05/docs/genui-live.md) |
| 怎样比较其他实现 | [OpenBlocks 的提示、演示与代码](OpenBlocks.md) · [同类 DSH 插件和公开工程资料](Review.md) |
| 之前怎么判断 | [上轮研究意见](01-prompt/Previous-opinion.md) · [阶段报告](https://github.com/taekchef/dsh-genui-alpha/blob/c03853d54368dd01a40fca5d26957d8fda863e05/docs/plans/2026-12-30-genui-answer-flow.md) |

本轮在 DSH Web 标准模式下调用真实 Flash，保留 32 个工具。4 道问题共 16 次尝试，11 次收到终答，含 10 份 GenUI 和 1 份普通文字表格。5 次遇到超出测试范围的请求而中断。工具总数含 5 个未执行请求。样本小，同题多次生成，无法据此判断哪种提示普遍更好。

## 版本与候选

- **已经进入 dev.33**　[本版说明](https://github.com/taekchef/dsh-genui-alpha/blob/c03853d54368dd01a40fca5d26957d8fda863e05/src/plugin/live.md)采用上一轮 D 组开头。可[看 dev.32 到 dev.33 的逐行变化](01-prompt/Live-dev32_to_Live-dev33.diff.txt)。支持 `Text muted` 等写法，优化流式追加。可选[参数表](01-prompt/Reference-off-by-default.txt)与保存前的分片合并默认关闭。实发时启用了选择回传，说明末尾多一句。
- **仅供评审**　[只改一句](01-prompt/Live-one-change.txt)和[重排全文](01-prompt/Live-candidate.txt)尚未用 Flash 对照，均未装进插件。查看[第一份改动](01-prompt/Live-dev33_to_Live-one-change.diff.txt)或[第二份改动](01-prompt/Live-dev33_to_Live-candidate.diff.txt)。
- **核对早期 E**　[原文](01-prompt/E-original.txt) · [dev.32](01-prompt/Live-dev32.txt) · [dev.33](01-prompt/Live-dev33.txt)。版本留档和默认加载路径分开维护。

## 更早的对照

目录号是研究批次。不同批次的字母含义可能不同。

| 批次 | 证据 |
|---|---|
| 64 · E 与 F | [实发提示](03-history/64/Prompts.txt) · [28 条结果](03-history/64/Results.csv) · [成对分析](03-history/64/Findings.md) |
| 68、69 · E 与 N | [问题](03-history/68/Questions.txt) · [各项指标](03-history/68/Metrics.csv) · [光笔的两条轨迹分类](03-history/69/Tool-counts.json) · [复核](03-history/69/Study.md) |
| 70 · dev.29 与 dev.30 | [结果](03-history/70/Results.csv) · [光笔 95 次](03-history/70/answers/01A2.txt) · [50 次](03-history/70/answers/01B.txt) · [挂画零工具](03-history/70/answers/02B.txt) · [复测记录](03-history/70/Study.md) |
| 71 · 星座、便当和薄荷 | [7 份终答](03-history/71/answers/) · [星座 112 次](03-history/71/answers/01C2.txt) · [请求顺序](03-history/71/tool-order.csv) · [参数表和流式试验](03-history/71/Findings.md) |

历史回答作为纯文本留档。问题用的是测试用例和合成数据。未公开私人会话、密钥、请求头、工具原命令和返回内容。分析中的判断可以被质疑，证据以对应批次为准。
