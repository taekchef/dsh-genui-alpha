阿遥，明天（周六）**13:30 到北楼 105**。带插线板只能从**北门**进，南门封了。读书交换会 **14:30 开始**。

```dsh-ui
<style>
  .todo {display:grid;grid-template-columns:auto 1fr;align-items:center;gap:0 16px}
  .todo label {display:flex;align-items:center;gap:9px;cursor:pointer;padding:10px 0;min-width:0}
  .todo input {margin:0;flex:none;width:17px;height:17px;accent-color:var(--accent)}
  .todo input:checked + span {text-decoration:line-through;color:var(--muted)}
  .todo small {white-space:nowrap}
</style>
<div class="todo">
  <span class="dim">今晚</span>
  <label><input id="scan" type="checkbox"><span>试扫群公告里的签到二维码 <small class="dim">（可选）</small></span></label>
  <span class="dim">明天出门前</span>
  <label><input id="pack" type="checkbox"><span>装好 <strong>2 个插线板</strong></span></label>
</div>
<script>
  ui.context(() => ({已试扫签到码:document.getElementById('scan').checked,已装好两个插线板:document.getElementById('pack').checked}))
</script>
```

**不用打印签到表，也不用拿钥匙。** 签到已改成扫码，钥匙由小方拿。欣会带 50 个袋子，白板笔夏还在找，暂时没定。
