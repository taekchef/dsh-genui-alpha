"""Recount the archived HTML fragments. Run inside the extracted directory."""
from audit import *
import hashlib
from collections import Counter
assert hashlib.sha256(P('tokenizer.json').read_bytes()).hexdigest()=='c90dfa01249db1be4245780a052ede752e1361c612ac6d08e2bdada7d599476b'
def read_json(name):return json.loads(P(name+'.json').read_text())
def words(s):
 d=BeautifulSoup(s,'html.parser')
 for tag in d.select('[aria-hidden="true"],script,style'):tag.decompose()
 return re.sub(r'\s+','',d.get_text())
def extract(s):return re.findall(r'<script>.*?</script>',s,re.S)
def score(s):
 r=analyze(s)
 return dict(total=r['tokens'],normalized=count('\n'.join(l.strip() for l in s.splitlines() if l.strip())),css=r['parts'].get('inline',0)+r['parts'].get('style',0),js=r['parts'].get('script',0),rules=len(r['defs']),inline=sum(r['styles'].values()))
baseline=read_json('audit')
for row in rows:
 for i in row['ids']:
  html=P(f'base/{i}.html').read_text()
  assert html in row['md']
  assert analyze(html)==baseline[i]
print('Raw responses and UI fragments',len(rows),len(baseline))
for keys in (list(baseline),[i for i in baseline if int(i[:2])<=16]):
 r=[baseline[i] for i in keys]
 repeated=[v for v in statswide(keys,baseline) if len({i[:2] for i in v[3].split(',')})>=2]
 parts_all=sum((Counter(x['parts']) for x in r),Counter())
 print(len(r),'fragments, tokens by category',dict(parts_all),'total',sum(parts_all.values()))
 print('Recurring CSS pairs, occurrences, all declarations',len(repeated),sum(x[1] for x in repeated),sum(len(x['decl']) for x in r))
print('All statements on font-size / gap / color')
for key in ('font-size','gap','color'):
 vals=Counter(d['value'] for r in baseline.values() for d in r['decl'] if d['name']==key)
 print(key,sum(vals.values()),len(vals),vals.most_common(6))
results=read_json('results')
for id,trial in results.items():
 original=P('base/'+id+'.html').read_text()
 for k,metrics in trial.items():
  src=P(k+'/'+id+'.html').read_text()
  assert words(src)==words(original) and extract(src)==extract(original)
  assert metrics==score(src)
for k in ('base','reuse','revised'):print(k,dict(sum((Counter(r[k]) for r in results.values()),Counter())))
comparison=read_json('browser')
print('Direct markers, changed, changed excluding width limits',[sum(v[j] for v in comparison['coverage']) for j in (2,3,5)])
for test in comparison['screens']:
 assert all(x['equal'] and x['overflow']==0 and not x['error'] for _,x in test['results'])
 assert not any(s['changed'] for s in test['deletion'].values())
 print('Saved WebKit checks',test['width'],test['theme'],len(test['results']))
print('Guide',count(guide),'trial',count(P('guide-trial.md').read_text()))
print('Extra savings: overview / scale / numeric alignment',list(map(sum,zip(*read_json('deltas').values()))))

