我把时间和新地点放到第一行，第二行提醒大家别去旧址，第三行收集迟到信息。你可以在这里继续改，**不会发到群里**。

```dsh-live v1
@js
const original = "周六下午三点，读书会改在东楼 205。\n别去原来的西楼啦。\n晚到的朋友请提前跟我说一声。"
const [draft,change]=useState(original)
const [saved,save]=useState(original)
const lines=draft.split("\n")
const warning=Array.from(draft).length>60?"请缩到 60 个字符以内，换行也计入。":
  lines.length!==3||lines.some(line=>!line.trim())?"请保留三行，每行都要有内容。":""
@end

<Field label="三行通知" rows={4} value={draft} onChange={change} error={warning}/>

<Row gap="sm">
  <Press variant="primary" disabled={!!warning||draft===saved} onPress={()=>save(draft)}>更新预览</Press>
  <Press disabled={draft===saved} onPress={()=>change(saved)}>撤销修改</Press>
</Row>

### 群消息预览

<Surface tone="subtle">
  <Stack gap="xs">
    {saved.split("\n").map((line,i)=><Text key={i}>{line}</Text>)}
  </Stack>
</Surface>

<Text size="caption" tone="muted">{draft===saved?"预览与草稿一致。":"预览保留上一次确认的文字，修改完成后点「更新预览」。"}</Text>
```
