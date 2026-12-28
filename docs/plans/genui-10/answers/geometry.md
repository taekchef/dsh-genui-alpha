```dsh-live v1
@js
const [a,rotate]=useState(30)
const c=Math.cos(a*Math.PI/180),s=Math.sin(a*Math.PI/180)
const x=128+150*c,y=205-150*s
@end

## 同样的拉力，方向不同

<Scene box={[0,0,400,270]} alt={"拉力 100 牛，与地面成 "+a+" 度，水平分量约 "+Math.round(c*100)+" 牛"}>
  <Line a={[28,231]} b={[370,231]} stroke="muted" />
  <Rect at={[65,179]} size={[63,52]} fill="accent"/>
  <Label at={[97,166]}>箱子</Label>
  <Polyline points={[[128,205],[x,205],[x,y]]} stroke="muted" width={1.5}/>
  <Group transform={[c,-s,s,c,128,205]}>
    <Line a={[0,0]} b={[144,0]} stroke="accent" width={3}/>
    <Path d="M150 0 L136 7 L136 -7 Z" fill="accent"/>
  </Group>
  <Circle at={[128,205]} r={6} fill="surface" stroke="accent" width={2}/>
  <Dot at={[x,205]} r={3.5} fill="body"/>
  <Label at={[x+8,y-4]} anchor="start">100 N</Label>
  <Label at={[x+8,224]} anchor="start" fill="muted">{Math.round(c*100)+" N"}</Label>
</Scene>

<Slider label="与地面的夹角" unit="°" min={15} max={75} value={a} onChange={rotate}/>

<Grid min={122}>
  <Stack gap="xs">
    <Text tone="muted" size="caption">水平分量</Text>
    <Value unit="N" size="display" digits={1}>{100*c}</Value>
  </Stack>
  <Stack gap="xs">
    <Text tone="muted" size="caption">竖直分量</Text>
    <Value unit="N" size="display" digits={1}>{100*s}</Value>
  </Stack>
</Grid>

拉力越接近竖直方向，分给水平方向的力就越小。
```
