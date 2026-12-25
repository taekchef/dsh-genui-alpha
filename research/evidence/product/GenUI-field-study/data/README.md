# dsh GenUI 实测复核包

主试验的可见回答缩短 3.1%，全程输出少 9.2%。去掉最长一道题，全程输出变成多 9.5%。这批结果支持优化默认样式，没有验证稳定的整轮降本。完整分析见“研究结论.md”。默认回放不修改模型原答，试加样式仅在手动切换后生效。

## 包里有什么

- `input/questions.json` 和 `input/replication.json` 是原题、是否新题、出场顺序。`criteria.md` 是人工核对要点。问题编号沿用上轮，编号不连续。
- `outputs/` 收录 36 条回答的可见原文、每个模型调用步骤的实际用量、工具名称、模型来源和提示校验记录。`answers` 是用户能看到的回复，按原顺序保存。无登录信息、推理原文、原始会话、工具输入输出、私有技能全文或个人路径。`views/` 是按插件解析的 31 段界面代码，后缀为 .txt，便于阅读。请用随附离线页在沙箱内回放。
- 主试验 A 和 B 各 12 次。A 用 `guide.md` 与 `theme.css`。B 用 `guide-trial.md`，在基础样式后追加 `add.css`。本机 DSH Web 0.2.2-rc.1，dsh-genui 2.0.0-alpha.1 隔离构建，基线提交 eaf1e7c。只改动了受测的插件说明和附加样式。
- 补测从主试验中挑了 5 题。D 原样再跑一次 B，C 换成可照写的例子。`input/C.md`、`input/D.md` 对应说明，样式分别为 `input/C.css`、`input/D.css`，均追加在基础样式之后。`input/*-identity.json` 保存插件说明、样式和构建摘要。各组都是首次提问，没有共享前一轮的历史对话。
- LA03、LB03 是主试验前有旧技能可用的环境诊断。`pilot-checks.json` 保留两次旧说明工具结果的长度、分词计数和摘要。主试验、补测均排除了旧 genui，未禁用其他技能。`allSkills` 为可见技能数，`others` 是其余技能名清单的摘要，`legacy` 是有无旧技能，`guide` 和 `asked` 表示已核对该版说明、问题是否逐字在事件中出现。
- `state/metrics.json` 是逐题用量及代码特征，`state/stats.json` 保存各比较范围，`state/markup.json` 提取样式块和静态属性，`state/reuse.json` 区分源码中的重复和实际生效。`runs.csv` 适合电子表格筛选。`notes.json` 是逐题的人工解读，与模型输出分开。
- `browser-checks.json` 保存两种主要尺寸下的浏览器检查、四种尺寸下的样式试验、交互操作记录。`style-attribution.json` 记录分组撤销公共规则的影响，`declaration-checks.json` 记录逐条临时禁用再恢复的影响，`unit-checks.json` 只检查单位同行的写法。`input/containment.css`、`input/paint-probe.css`、`input/unit.css` 是额外诊断，未参与模型生成。
- `verify.py` 复算用量、样式数、浏览器记录等核心结论。`SHA256SUMS` 是包内其他文件的摘要。

## 怎样读数字

可见回复用官方分词器本地复算。`ui` 只包含界面片段本身，不包含围栏，拆成 `css`、`js`、`markup`。CSS 包括 style 块和行内样式，JS 包括 script 内拼接的标签。按每个 token 的起始字节归类。`outside` 为可见回复总量与片段分词量之差，含围栏、正文、分段边界影响。`visible` 是完整可见文本，原始 Markdown 符号保留。

`out` 为服务返回的各步 outputTokens 之和，包含推理、工具调用与可见内容。`rest` 为其与本地可见分词的差，不能直接叫作推理用量。`inp` 为未缓存输入，`cached` 为缓存读取，`sum` 为多步服务总用量，包含重复上下文。实际账单没有在本研究核对。`sec` 是从问题事件到该轮结束的秒数。`first` 是首个非空可见片段的事件时间，`times` 是每个界面围栏开始与闭合的事件时间，`readable` 仅在界面开头时推迟到围栏闭合，均不表示真实屏幕绘制时刻。

浏览器记录中 `350d` 为 350 像素深色，`680` 为 680 像素浅色，`340` 与 `760d` 为补充的浅色和深色检查。`K` 开头的 15 个片段来自上轮，仅作样式回归参照，本包不重复收录其原始内容。`base`、`after`、`without` 四项依次是整体溢出像素、内容高度、局部横向滚动范围、带语义色的空白 .fill 元素背景色。`changed` 记录禁用附加样式后的变化节点数，`patch` 记录试加规则后的变化节点数。颜色和计算属性有变化不等于效果更好。交互只核对记录中的具体操作，未发起下一轮对话。

## 离线复核

解压后在当前目录用 Python 3 运行以下命令，不会发送请求或调用模型。

```sh
python3 verify.py
```

如需重新分词，另备与归档一致的 [官方 tokenizer.json](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/314113f8a7dadb388215396ba5fbee2c610a04d6/tokenizer.json) 和 tokenizers 1.0.0，再传入已有的本地文件路径。脚本先校验摘要。复核包不含第三方模型资源，不需要凭据。

```sh
python3 verify.py --tokenizer /path/to/tokenizer.json
```

上面的脚本复核已保存记录。它不会重新访问 DSH、再跑模型或自动启动浏览器。要验证当前展示，可在“DeepSeek-实测复盘.html”选同题、同一版本与宽度操作。
