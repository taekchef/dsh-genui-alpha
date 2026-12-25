from pathlib import Path as P
from collections import Counter,defaultdict
import json,re,sys,statistics
sys.path.insert(0,'./pylib')
import tinycss2 as css
from bs4 import BeautifulSoup
from tokenizers import Tokenizer
t=Tokenizer.from_file('tokenizer.json').compile()
def count(txt):
 return len(t.encode(txt,add_special_tokens=False).ids)
guide=P('guide.md').read_text()
theme=P('theme.css').read_text()
rows=json.loads(P("rows.json").read_text())
helpers=set('row stack grid overview fill push dim metric label paper soft scroll notice badge tint primary'.split())
theme_vars=set(re.findall(r'--([\w-]+)\s*:',theme))
def parts(src):
 labels=['html']*len(src.encode())
 attr=re.compile(r'''[ \n\t]+style\s*=\s*(?:"[^"]*"|'[^']*')''',re.I)
 blocks=re.compile(r'<(script|style)\b[^>]*>.*?</\1>',re.I|re.S)
 def mark(start,end,kind):
  i=len(src[:start].encode());j=len(src[:end].encode())
  labels[i:j]=[kind]*(j-i)
 for m in attr.finditer(src):mark(*m.span(),'inline')
 for m in blocks.finditer(src):mark(*m.span(),m[1])
 i=0; result=Counter()
 tokens=t.tokenize(src)
 assert len(tokens)==count(src)
 for token in tokens:
  result[labels[i]]+=1
  i+=len(token)
 assert i==len(labels),(i,len(labels))
 return dict(result)
def analyze(s):
 soup=BeautifulSoup(s,'html.parser')
 tags=[e for e in soup.find_all() if e.name not in ('style','script')]
 classes=Counter(c for tag in tags for c in tag.get('class',[]))
 tones=Counter(tag.get('data-tone') for tag in tags if tag.has_attr('data-tone'))
 tokens=Counter(re.findall(r'var\(\s*--([a-zA-Z0-9_-]+)',s))
 markers=sum(any(k in helpers for k in tag.get('class',[])) or tag.has_attr('data-tone') for tag in tags)
 decl=[];selectors=[];styles=Counter()
 def dec(body,sel):
  for d in css.parse_declaration_list(body,skip_comments=True,skip_whitespace=True):
   if d.type=='declaration':
    value=css.serialize(d.value).strip()
    value=re.sub(r'\s*([(),/])\s*',r'\1',re.sub(r'\s+',' ',value))
    decl.append(dict(name=d.name,value=value,where=sel))
 def process(parsed):
  for rule in parsed:
   if rule.type=='at-rule' and rule.content:process(css.parse_rule_list(rule.content))
   elif rule.type=='qualified-rule':
    sel=css.serialize(rule.prelude).strip()
    selectors.append(sel)
    dec(rule.content,sel)
 for st in soup.select('style'):process(css.parse_stylesheet(st.get_text()))
 for tag in tags:
  if tag.get('style'):
   dec(tag['style'],'@inline')
   styles[re.sub(r'\s*([;:,])\s*',r'\1',tag['style'].strip(' ;'))]+=1
 full=parts(s)
 shadow=sorted({c for sel in selectors for c in re.findall(r'\.([_a-zA-Z-][\w-]*)',sel) if c in helpers and c in classes})
 return dict(parts=full,tokens=sum(full.values()),tags=len(tags),semantic=Counter(tag.name for tag in tags),classes=classes,helper={c:n for c,n in classes.items() if c in helpers},marked=markers,vars=tokens,tones=tones,defs=selectors,decl=decl,styles=styles,shadow=shadow)
def where(ids,stats,func):return [i for i in ids if func(stats[i])]
def statswide(ids,st):
 a=defaultdict(Counter)
 for i in ids:
  for d in st[i]['decl']:a[d['name']+':'+d['value']][i]+=1
 repeated=[(k,sum(v.values()),len(v),','.join(v)) for k,v in a.items() if len(v)>=2]
 return sorted(repeated,key=lambda r:(r[2],r[1]),reverse=True)
def report():
 st={p.stem:analyze(p.read_text()) for p in sorted(P("base").glob('*.html'))}
 P('audit.json').write_text(json.dumps(st,ensure_ascii=False,indent=1))
 print('GUIDE',count(guide))
 for i,r in st.items():
  print(i,r['tokens'],[r['parts'].get(k,0) for k in ('style','inline','script')],len(r['decl']),len(r['defs']),sum(r['styles'].values()),r['marked'],'/',r['tags'],dict(r['helper']),'also redefined:',r['shadow'])
 for ids in [[i for i in st if int(i[:2])<=16],list(st)]:
  def val(k):return sum((Counter(st[i][k]) for i in ids),Counter())
  def grouped(k):return Counter(c for i in ids for c in st[i][k])
  def propcount(k):return Counter(d[k] for i in ids for d in st[i]['decl'])
  total=sum(val('parts').values())
  print('N',len(ids),'total',total,'parts',dict(val('parts')), 'css%',round((val('parts')['inline']+val('parts')['style'])*100/total,1))
  print('direct',sum(st[i]['marked'] for i in ids),'tags',sum(st[i]['tags'] for i in ids))
  for k in ('helper','vars','tones'):
   print(k,len(where(ids,st,lambda x:x[k])),dict(grouped(k)),sum(val(k).values()))
  print('STYLE',len(where(ids,st,lambda r:r['defs'])),'inline',len(where(ids,st,lambda r:r['styles'])),sum(val('styles').values()),'defs',sum(len(st[i]['defs']) for i in ids))
  print('N DECL',sum(propcount('name').values()),'common',propcount('name').most_common(16))
  print('HEAVY',statswide(ids,st)[:13])
  print('vars undefined',set(val('vars'))-theme_vars,'tags',dict(val('semantic')))
  print('shared among groups',sum(v[1] for v in statswide(ids,st) if len({x[:2] for x in v[3].split(',')})>=2))
if __name__=='__main__':report()
