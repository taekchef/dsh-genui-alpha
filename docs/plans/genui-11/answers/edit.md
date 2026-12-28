```dsh-live v1
@js
const [name,rename]=useState("周末读书会")
const [count,change]=useState(8)
const [frozen,lock]=useState(false)
const [open,toggle]=useState(false)
@end

## 编辑和校验

<Field label="活动名称" value={name} readOnly={frozen} error={!name.trim()?"请填写活动名称":name.length>20?"活动名称请控制在 20 个字以内":""} onChange={rename}/>

<NumberField label="参加人数" min={1} max={30} step={1} unit="人" value={count} readOnly={frozen} onChange={change}/>

<Slider label="快速调整人数" value={count} onChange={change} disabled={frozen} min={1} max={30} unit="人"/>

<Switch label="锁定编辑" value={frozen} onChange={lock}/>

<Surface tone="subtle">
  <Stack gap="xs">
    <Text size="caption" tone="muted">{name.trim() || "未命名活动"} · 场地费 240 元</Text>
    <Value digits={2} size="display" unit="元 / 人">{240/count}</Value>
  </Stack>
</Surface>

<Disclosure label="输入、提交及恢复" open={open} onChange={toggle}>
  <Text>人数只能输入 1 到 30 的整数。按回车或离开输入框确认，按 Esc 恢复已确认的人数。草稿有错时保留上次结果。</Text>
</Disclosure>
```
