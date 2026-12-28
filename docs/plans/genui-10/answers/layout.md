```dsh-live v1
@js
const [on,setOn]=useState(true)
function Reading({name,n}) {
  return <Stack gap="xs">
    <Text size="caption" tone="muted">{name}</Text>
    <Value size="display" unit="℃" tone="accent">{n}</Value>
  </Stack>
}
@end

## 三个读数，两个主题

<Grid>
  <Reading name="山脚" n={22}/>
  <Theme accent={on?"teal":"blue"}>
    <Fragment>
      <Reading name="半山" n={16}/>
      <Reading name="山顶" n={9}/>
    </Fragment>
  </Theme>
</Grid>

<Switch label="给后两项用局部强调色" value={on} onChange={setOn}/>

### 同一组信息放进两栏

<Split min={210} ratio={[4,3]}>
  <Surface tone="subtle">
    <Text weight="bold">沿路升高，气温逐渐下降</Text>
    <Text>山脚到山顶相差 13 ℃，上山可以多带件外套。</Text>
  </Surface>
  <Surface tone="inverse">
    <Stack gap="xs">
      <Text size="caption" tone="muted">山顶的体感温度</Text>
      <Value size="display" unit="℃">{7}</Value>
    </Stack>
  </Surface>
</Split>

### 什么时候要容器

<Box gap="xs" pad={0}>
  <Text>这两行只需要靠近一点，透明容器就够了。</Text>
  <Text size="caption" tone="muted">三处为同一时刻的示例读数，未接入实时数据。</Text>
</Box>
```
