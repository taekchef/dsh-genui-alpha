两种分法都只需再转 **2 笔**，钱都转给小满。林林昨天转的 100 元已经抵扣，已退回的 300 元押金不计入开销。

```dsh-ui
<style>
table{width:100%;font-variant-numeric:tabular-nums;border-collapse:collapse;font-size:clamp(13px,3.4vw,15px)}
th,td{padding:10px 3px;text-align:right;white-space:nowrap}
th:first-child,td:first-child{text-align:left}
thead th{font-size:.92em;color:var(--muted);font-weight:500}
tbody td:nth-child(2),tbody td:nth-child(3){font-weight:650}
tfoot{border-top:1px solid var(--line);font-weight:600}
details{margin-top:12px}
summary{cursor:pointer;font-size:14px}
details table{margin-top:8px;font-size:13px}
details td,details th{padding:6px 3px}
details tbody td:nth-child(n){font-weight:400}
</style>
<table aria-label="剩余转账金额，单位为元">
<thead><tr><th>剩余转账（元）</th><th>停车自付</th><th>三人平分</th><th>平分后</th></tr></thead>
<tbody>
<tr><td>阿哲 → 小满</td><td>251</td><td>211</td><td>少付 40</td></tr>
<tr><td>林林 → 小满</td><td>6</td><td>26</td><td>多付 20</td></tr>
</tbody>
<tfoot><tr><td>小满还应收</td><td>257</td><td>237</td><td>少收 20</td></tr></tfoot>
</table>
<details>
<summary>核对每人分摊明细 · 共花 1,555 元</summary>
<table aria-label="三人各自应承担的费用，单位为元">
<thead><tr><th>费用（元）</th><th>小满</th><th>阿哲</th><th>林林</th></tr></thead>
<tbody>
<tr><td>民宿</td><td>280</td><td>280</td><td>280</td></tr>
<tr><td>晚餐</td><td>134</td><td>134</td><td>0</td></tr>
<tr><td>车票</td><td>105</td><td>105</td><td>105</td></tr>
<tr><td>打车</td><td>36</td><td>0</td><td>36</td></tr>
</tbody>
<tfoot>
<tr><td>阿哲自付停车后合计</td><td>555</td><td>579</td><td>421</td></tr>
<tr><td>三人平分停车后合计</td><td>575</td><td>539</td><td>441</td></tr>
</tfoot>
</table>
<p class="dim">停车费 60 元，平分每人 20 元。算上昨天的转账，小满实际已出 812 元（912 − 100），阿哲 328 元，林林 415 元（315 + 100）。</p>
</details>
```
