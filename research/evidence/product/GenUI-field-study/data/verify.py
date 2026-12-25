"""Read-only checks for the exported GenUI study. No network or model calls."""
import argparse
from pathlib import Path
import json
from hashlib import sha256
from collections import Counter,defaultdict
from statistics import median
import re
root=Path(__file__).resolve().parent
arg=argparse.ArgumentParser()
arg.add_argument('--tokenizer',type=Path,help='Optional official DeepSeek V4.1 Flash tokenizer.json')
args=arg.parse_args()
if not __debug__:raise RuntimeError('Run Python with assertions enabled.')
def read(p):return (root/p).read_text(encoding='utf-8')
def load(p):return json.loads(read(p))
def h(b):return sha256(b).hexdigest()
def digest(s):return h(s.strip().encode())
for line in read('SHA256SUMS').splitlines():
 key,path=line.split('  ',1)
 assert h((root/path).read_bytes())==key,path
qs=load('input/questions.json')
rep=load('input/replication.json')
m=load('state/metrics.json')
mark=load('state/markup.json')
stats=load('state/stats.json')
browser=load('browser-checks.json')
styles=load('style-attribution.json')
decl=load('declaration-checks.json')
shared=load('state/reuse.json')
pilot=load('pilot-checks.json')
idset={q['id'] for q in qs}
set2={q['id'] for q in rep}
assert len(idset)==12 and len(set2)==5 and set2.issubset(idset)
expected={g+n for g in 'AB' for n in idset}|{g+n for g in 'CD' for n in set2}|{'LA03','LB03'}
assert set(m)==expected
guides={'A':read('guide.md'),'B':read('guide-trial.md'),'C':read('input/C.md'),'D':read('input/D.md')}
builds={x:load('input/'+x+'-identity.json')for x in 'ABCD'}
for x,v in builds.items():
 addon='' if x=='A' else '\n'+read('add.css' if x=='B' else 'input/'+x+'.css')
 assert digest(guides[x])==v['guide']
 assert digest(read('theme.css')+addon)==v['styles']
assert builds['B']['bundle']==builds['D']['bundle'] and len({builds[k]['client']for k in 'BCD'})==1
if args.tokenizer:
 from tokenizers import Tokenizer
 assert h(args.tokenizer.read_bytes())=='c90dfa01249db1be4245780a052ede752e1361c612ac6d08e2bdada7d599476b'
 tok=Tokenizer.from_file(str(args.tokenizer))
 if hasattr(tok,'compile'):tok=tok.compile()
 def ct(s):return len(tok.encode(s,add_special_tokens=False).ids)
 assert [ct(guides[g].strip())for g in 'ABCD']==[1049,1047,1095,1047]
 def classify(s):
  groups=['html']*len(s.encode())
  attr=re.compile(r'''[ \n\t]+style\s*=\s*(?:"[^"]*"|'[^']*')''',re.I)
  blocks=re.compile(r'<(script|style)\b[^>]*>.*?</\1>',re.I|re.S)
  for pat in (attr,blocks):
   for hit in pat.finditer(s):
    i=len(s[:hit.start()].encode());j=len(s[:hit.end()].encode())
    tag='inline' if pat is attr else hit[1].lower()
    groups[i:j]=[tag]*(j-i)
  parts=Counter()
  off=0
  for piece in tok.tokenize(s):
   parts[groups[off]]+=1
   off+=len(piece)
  assert off==len(groups)
  return dict(parts)
skillsets=set()
for tag,v in m.items():
 row=load('outputs/'+tag+'.json')
 assert row['reason']=='completed'and row['asked']and row['guide']and row['v']+row['id']==tag
 assert row['guideSha']==builds[row['v'].lstrip('L')]['guide']
 assert all(x['provider']=='deepseek-official'and x['model']=='deepseek-flash'for x in row['steps'])
 skillsets.add(row['others'])
 assert row['allSkills']==(41 if tag.startswith('L') else 40) and row['legacy']==tag.startswith('L')
 assert len(row['steps'])==len(row['usage'])==v['steps']
 for k,vk in [('inputTokens','inp'),('cacheReadTokens','cached'),('outputTokens','out'),('totalTokens','sum')]:
  assert sum(x.get(k,0)or 0 for x in row['usage'])==row['totals'][k]==v[vk],(tag,k)
 assert v['inp']+v['cached']+v['out']==v['sum']
 assert v['visible']==v['outside']+v['ui']
 assert v['ui']==v['css']+v['js']+v['markup']
 assert v['invalid']==0 and v['n']in (0,1)
 if args.tokenizer:assert sum(ct(s) for s in row['answers'])==v['visible']
 if v['n']:
  key=tag+'-0'
  src=read('views/'+key+'.html.txt')
  assert any(src in a for a in row['answers'])
  if args.tokenizer:
   assert ct(src)==v['ui'] and classify(src)==mark[key]['parts'],key
  assert sum(mark[key]['parts'].values())==v['ui']
assert len(skillsets)==1 and len(mark)==31
assert len(pilot)==2 and all(i['toolResultTokens']==11676 and i['characters']==27450 and i['skill']=='genui' for i in pilot)
for name,group in stats.items():
 left,right={'example':'DC','repeat':'BD'}.get(name,'AB')
 needs=group['ids']
 for ref,k in ((left,'left'),(right,'right')):
  subset=[m[ref+n]for n in needs]
  for field in ('ui','visible','css','js','markup','outside','out','sum','cached','inp'):
   assert sum(v[field] for v in subset)==group[k][field],(name,k,field)
  assert group[k]['secMed']==round(median(v['sec']for v in subset),2)
  assert group[k]['withUI']==sum(bool(v['ui']) for v in subset)
 for field in ('ui','css','visible','out'):
  a,b=[group[k][field]for k in ('left','right')]
  assert group['diff'][field]['change']==b-a
  if a:assert group['diff'][field]['pct']==round(100*(b-a)/a,1)
s=stats['all']
assert stats['both']['diff']['ui']['change']==-2922 and stats['changed']['diff']['ui']['change']==2705
assert s['diff']['ui']['change']==-217 and s['diff']['out']['less']==s['diff']['out']['more']==6
assert set(stats['all']['ids'])==idset and set(stats['example']['ids'])==set2
assert set(stats['no08']['ids'])==idset-{'08'} and stats['no08']['diff']['out']['change']==9548
allkeys=set(mark)
for env,runs in browser['ablation'].items():
 assert len(runs)==46 and set(runs)>=allkeys
 if env in ['350d','340']:
  assert runs['B03-0']['base'][0]==(43 if env=='350d'else 53)
  assert runs['B03-0']['after'][0]==0
 assert runs['A22-0']['base'][3]==['rgba(0, 0, 0, 0)']*4
 assert len(set(runs['A22-0']['after'][3]))>1
for tag in browser['screens'].values():
 assert not tag['pageErrors'] and set(tag['cases'])==set(m)
 assert all(not f['error']for r in tag['cases'].values() for f in r['frames'])
actions=[x for runs in browser['actions'].values()for x in runs]
assert len(actions)==29 and not any(z['error'] for z in actions)
for i,v in enumerate([19,17,53]):
 assert str(v)+' 元' in browser['actions']['C25'][i]['contents']
real={k for k in m if k[0] in 'BCD' and any(r[k+'-0']['changed']for r in browser['ablation'].values()if k+'-0'in r)}
assert real=={'B03','B10','B23','C03','C23','C25','D24'}
for attr,n in [('native',17),('emphasis',17),('layout',12),('tone',15)]:
 assert n==sum(any(z[k]['effects'][attr]for z in styles.values())for k in allkeys if k[0]in 'AB')
for z in styles.values():assert all(not v['restored']and not v['effects']['keep']for k,v in z.items()if k!='rules')
cross=defaultdict(set);ctotal=Counter()
for k,v in mark.items():
 if k[0]not in 'AB':continue
 for d in v['decl']:
  a=(d['name'],d['value']);ctotal[a]+=1;cross[a].add(k[1:3])
assert sum(ctotal.values())==1217 and sum(i for p,i in ctotal.items()if len(cross[p])>1)==865
out=defaultdict(lambda:[0,0,0])
for k,a in decl['350d'].items():
 b=decl['680'][k]
 assert len(a)==len(b)
 for x,y in zip(a,b):
  assert x['k']==y['k']and x['where']==y['where']and not x['reset']and not y['reset']
  v=out[x['k']];v[0]+=1;v[1]+=int(bool(x['effect']or y['effect']));v[2]+=int(bool(x['effect']and y['effect']))
assert dict(out)==decl['aggregate'] and [sum(a[i]for a in out.values())for i in range(3)]==[305,280,279]
print('通过 · 36 条回答 / 31 个界面 / 24 次主实验 / 10 次补测 / 2 次环境诊断')
print('界面用量',s['left']['ui'],'→',s['right']['ui'],'／全程输出',s['left']['out'],'→',s['right']['out'])
print('浏览器记录 · 19 个主试验界面，29 次操作，305 处样式检查')
print('已按原始回答与官网分词器重新计数' if args.tokenizer else '本次复核使用存档中的分词计数')

