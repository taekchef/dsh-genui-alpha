**从南门进，到小桥前右转。** 示例里的无障碍路线沿湖岸绕开台阶，到东侧的版画馆约 6 分钟。

```dsh-live v1
@js
const [avoid,stepFree]=useState(true)
const [transcript,show]=useState(false)
const [attach,choose]=useState(false)
const route=avoid?[[236,268],[236,191],[284,191],[326,216],[414,216],[457,168],[457,108]]:[[236,268],[236,191],[320,148],[398,148],[457,108]]
function Grove({x,y}){
  return <Group transform={[1,0,0,1,x,y]}>
    <Circle at={[0,0]} r={15} fill="#99C7A3" stroke="none"/>
    <Circle at={[14,9]} r={11} fill="#5B9B77" stroke="none"/>
    <Circle at={[-10,12]} r={9} fill="#6BAE88" stroke="none"/>
  </Group>
}
@end

<Viewport pan zoom>
  <Scene box={[0,0,600,300]} alt={avoid?"南门进，到小桥前右转，沿湖边步道抵达版画馆。":"南门进，到小桥前右转，沿直路经台阶到版画馆。"}>
    <Rect at={[0,0]} size={[600,300]} fill="#E7EFDE"/>
    <Path d="M-5 190 Q90 103 191 145 Q225 165 265 88 Q308 2 365 51 Q401 99 303 146 Q253 180 360 214 Q439 239 502 176 Q544 148 608 172 V237 Q568 193 514 241 Q396 304 312 251 Q233 184 198 187 Q96 163 0 226 Z" fill="#ADD7E4"/>
    <Path d="M0 116 Q146 -1 205 55 L224 89 L173 117 Q116 92 0 155 Z M411 0 L452 20 L559 33 L600 60 V0 Z" fill="#C7DFB8"/>
    <Path d="M-5 262 H155 L235 242 L351 290 M8 75 H170 L236 128 V194 M305 15 H546 V95 L454 106 M0 271 L88 300" stroke="#FFFFFF" width={13} fill="none"/>
    <Rect at={[213,135]} size={[46,50]} fill="#D4B38C"/>
    <Polyline points={[[236,300],[236,191],[284,191],[326,216],[414,216],[457,168],[457,108]]} width={16} stroke="#FFFFFF"/>
    <Polyline points={[[236,191],[320,148],[398,148],[457,108]]} width={14} stroke="#FFFFFF"/>
    {Array.from({length:6},(_,i)=><Line key={i} a={[349+i*6,135]} b={[349+i*6,161]} stroke="#78766B" width={2}/>)}
    {[[38,30],[95,115],[137,125],[151,202],[191,216],[360,91],[391,40],[534,207],[490,244],[540,266],[40,226]].map(([x,y],i)=><Grove x={x} y={y} key={i}/>)}
    <Path d="M424 50 H526 V101 H424 Z" fill="#C78359"/>
    <Rect at={[418,43]} size={[103,50]} fill="#985C40"/>
    <Rect at={[56,67]} size={[100,40]} fill="#8B735C"/>
    <Label at={[106,94]} fill="#FFFFFF">入口展厅</Label>
    <Label at={[470,76]} fill="#FFFFFF">版画馆</Label>
    <Label at={[363,123]} fill="#384542">台阶</Label>
    <Label at={[150,163]} fill="#214B63">小桥</Label>
    <Label at={[174,276]} fill="#384542">南门</Label>
    <Polyline points={route} width={6} stroke="#1252A4"/>
    {[[236,268],[457,108]].map(([x,y],i)=><Circle key={i} at={[x,y]} r={8} fill="#FFFFFF" stroke="#1252A4" width={5}/>)}
  </Scene>
</Viewport>

<Switch label="避开台阶" value={avoid} onChange={stepFree}/>

**{avoid?"沿湖步道 · 约 6 分钟":"经过台阶 · 约 4 分钟"}**　{avoid?"到桥前朝东，沿湖岸走到蓝线转弯处再向北。":"到桥前斜向右前方，经过台阶后向右走。"}

<Disclosure label="查看导览文字稿" open={transcript} onChange={show}>
  <Text>南门正前方是小桥。版画馆在湖东侧，入口朝南。入口展厅在桥的西侧。</Text>
</Disclosure>

<Checkbox label="预览中附上导览文字稿" value={attach} onChange={choose}/>

<Surface tone="subtle">
  <Text weight="bold">待分享内容 · 仅预览</Text>
  <Text>{avoid?"从南门进，到小桥前右转，沿湖绕开台阶，约 6 分钟。":"从南门进，到小桥前右转，经过台阶，约 4 分钟。"}</Text>
  {attach&&<Text size="caption">导览文字稿　南门正前方是小桥。版画馆在湖东侧，入口朝南。入口展厅在桥的西侧。</Text>}
  <Press disabled>发送给同行人</Press>
</Surface>
```

这是离线示意图。没有读取你的位置、打开文件或发送消息。
