**18:00 按快门，17:50 到现场。** 太阳从 4° 降到地平线要 20 分钟。

```dsh-live v1
@js
const [minutes, setMinutes] = useState(20)
const [guide, setGuide] = useState(true)
const deg = minutes / 5
const y = 178 - deg * 22
const time = minutes > 20 ? "17:"+(80-minutes) : "18:"+String(20-minutes).padStart(2,"0")
const delta = Math.abs(minutes-20)
const rock = "#183D52"
const ink = "#112F43"
const blend = (a,b,f) => "#" + a.map((n,i)=>Math.round(n+(b[i]-n)*f).toString(16).padStart(2,"0")).join("")
function Pine({x,h,s}) {
  return <Group transform={[s,0,0,s,x,h]}>
    <Path fill={ink} d="M0 -39 L-5 -25 L-2 -26 L-8 -16 L-4 -17 L-11 -6 L-3 -8 L-2 2 L2 2 L3 -8 L11 -6 L4 -17 L8 -16 L2 -26 L5 -25 Z" />
  </Group>
}
function Tower() {
  return <Group>
    <Path d="M382 185 L391 124 H413 L422 185 Z" fill="#FFEFCA"/>
    <Path d="M403 124 H413 L422 185 H403 Z" fill="#DBB294"/>
    <Path d="M389 138 H415 L417 152 H387 Z" fill="#C24932"/>
    <Path d="M404 138 H415 L417 152 H404 Z" fill="#9A3A31"/>
    <Path d="M385 163 H419 L421 177 H383 Z" fill="#BD432E"/>
    <Rect at={[392,107]} size={[20,15]} fill={ink}/>
    <Rect at={[395,109]} size={[6,10]} fill="#FFDB84"/>
    <Rect at={[403,109]} size={[6,10]} fill="#FFFCCB"/>
    <Path d="M388 106 L402 95 L416 106 Z" fill="#9E3928"/>
    <Line a={[402,90]} b={[402,98]} width={2} stroke={ink}/>
    <Line a={[385,122]} b={[419,122]} width={4} stroke={ink}/>
    <Polyline points={[[385,121],[385,115],[419,115],[419,121]]} stroke={ink}/>
    {[131,156,177].map(v=><Rect key={v} at={[399,v-3]} size={[5,7]} fill={ink}/>)}
  </Group>
}
@end

<Scene box={[0,0,640,260]} alt={time+"，太阳高度 "+deg.toFixed(1)+" 度，塔尖 4 度。太阳沿塔尖正上方的竖线移动。"}>
  <Rect at={[0,0]} size={[640,180]} fill="#FFC48E"/>
  {Array.from({length:45},(_,i)=><Rect key={i} at={[0,4*i]} size={[640,7]}
    fill={blend([245,158,119],[255,228,163],i/44)}/>)}
  <Path fill="#FFE4B0" d="M0 75 Q69 68 92 73 Q110 64 147 73 L198 77 H0 Z M176 39 Q222 33 243 39 L292 42 H166 Z M519 54 Q576 47 587 50 Q604 44 640 48 V55 Z" />
  <Circle at={[402,y]} r={39} fill="#FFF4B2" stroke="none"/>
  <Circle at={[402,y]} r={33} fill="#FFFBD8" stroke="none"/>
  <Path d="M0 109 Q42 110 81 139 Q121 118 159 145 Q184 141 219 155 L314 179 H0 Z M463 179 Q502 148 540 153 Q582 115 640 116 V179 Z" fill="#D58D77"/>
  <Path d="M0 136 Q34 125 78 150 L129 157 Q147 153 162 162 L212 170 L218 179 H0 Z M476 179 Q505 162 537 161 L568 151 L592 153 L640 130 V179 Z" fill="#946D71"/>
  <Rect at={[0,178]} size={[640,82]} fill="#488B9E"/>
  <Rect at={[0,178]} size={[640,13]} fill="#74ADAE"/>
  {Array.from({length:60},(_,i)=>{
    const x = (i*137)%640
    const h = 180+(i*53)%76
    return <Line key={i} a={[x,h]} b={[x+8+i%7*6,h]} stroke={i%3?"#90C1B9":"#276982"} width={1+i%2}/>
  })}
  <Path d="M0 150 L44 158 L53 173 L84 177 L87 184 L136 193 L0 194 Z" fill="#345669"/>
  <Path d="M353 191 L378 174 H440 L462 184 L486 181 L532 191 L549 208 L588 213 L617 240 L317 220 Z" fill={rock}/>
  <Tower/>
  <Rect at={[439,165]} size={[29,17]} fill="#FDD5A2"/>
  <Path fill={ink} d="M431 166 L446 155 H462 L475 166 Z M445 171 H451 V183 H445 Z"/>
  <Path fill="#BE7150" d="M272 211 L309 193 L335 192 L351 181 L387 178 L406 182 L435 179 L456 185 L478 181 L534 195 L457 205 Z"/>
  <Path fill={rock} d="M246 219 L288 204 L320 199 L341 189 L380 190 L395 185 L436 191 L462 187 L487 194 L557 201 L611 244 Z"/>
  <Path fill="#28536A" d="M242 219 L277 205 L308 201 L343 193 L312 205 L290 207 L280 215 Z M319 216 L363 195 L387 195 L351 206 Z"/>
  <Path fill={ink} d="M248 219 L283 209 L310 211 L341 208 L357 212 L384 206 L400 211 L437 198 L464 205 L489 200 L522 213 L544 199 L592 177 L640 174 V260 H353 L368 250 L421 245 L405 237 L482 232 L422 224 L240 221 Z"/>
  {[566,583,603,614,639].map((x,i)=><Pine key={x} x={x} h={199-i*4} s={[0.6,0.9,1.6,1,2.2][i]}/>)}
  <Path d="M0 202 L15 207 L41 231 L67 227 L112 247 L165 254 L184 260 H0 Z" fill={ink}/>
  <Path d="M155 209 H202 L192 216 H164 Z M179 177 V206 H157 Z M182 185 L196 206 H182 Z" fill="#FDE3AC"/>
  <Path d="M89 94 Q94 91 98 96 Q103 90 110 92 M119 83 Q123 81 127 85 Q131 80 137 81 M116 109 Q119 108 122 111 Q125 107 130 108" stroke={rock} fill="none" width={1.6}/>
  {guide && <Group>
    <Line a={[243,90]} b={[400,90]} stroke={ink} width={1.6} />
    <Rect at={[145,74]} size={[108,31]} fill={ink}/>
    <Label at={[199,96]} fill="#FFFFFF">塔尖 4°</Label>
  </Group>}
</Scene>

<Row align="baseline" justify="between">
  <Text size="display" weight="bold">{time}</Text>
  <Text weight="medium" tone="accent">太阳高度 {deg.toFixed(1)}°</Text>
</Row>

<Slider label="距日落" value={minutes} min={0} max={30} unit="分钟" onChange={setMinutes} />

<Row justify="between" align="center">
  <Switch label="塔尖参考线" value={guide} onChange={setGuide} />
  <Press variant="plain" onPress={()=>setMinutes(20)}>回到对齐时刻</Press>
</Row>

**{delta===0?"现在正好对齐。":minutes>20?"再过 "+delta+" 分钟就对齐。":"已经错过 "+delta+" 分钟了。"}** {delta===0?"太阳中心和塔尖在同一高度。":minutes>20?"太阳还在塔尖上方。":"太阳中心已经低于塔尖。"}
```

这里算的是高度。现场还要左右移动机位，让太阳中心和塔尖在水平方向上也对齐。
