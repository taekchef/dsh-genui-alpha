from audit import *
def source(id,v):return P(v+'/'+id+'.html').read_text()
def cut(s,a,b):
 i=s.index(a);return s[i:s.index(b,i)]
def partial(id):
 x=source(id,'reuse')
 y=source(id,'revised')
 if id=='03':
  x=x.replace(cut(x,'.stats{','.line{'),'')
  x=x.replace(cut(x,'<div class="grid stats">','<hr>'),cut(y,'<div class="overview">','<hr>'))
 if id=='11':
  x=x.replace(cut(x,'.times{','.ruler {'),'')
  x=x.replace(cut(x,'<div class="soft overview times">','<div class="scroll"'),cut(y,'<div class="soft overview"','<div class="scroll"'))
 if id=='10':x=y
 return x
res={}
for id in ['03','07','08','10','11']:
 first=count(source(id,'reuse')); second=count(partial(id)); third=count(source(id,'revised'))
 res[id]=[first-second if id!='10' else 0,second-third,first-second if id=='10' else 0]
print(res,list(map(sum,zip(*res.values()))))
old=guide.split('## 可直接使用\n\n')[1].split('\n\n')[0]
new=P('short.txt').read_text().strip().replace('标点。','标记位置。table.numbers 首列后右对齐。')
P('guide-trial.md').write_text(guide.replace(old,new))
print(count(guide),count(old),count(new),count(guide.replace(old,new)),count(guide.replace(old,old+'\n'+P('extra.txt').read_text().strip())))
P('deltas.json').write_text(json.dumps(res))
for id in ['03','07','10']:
 raw=source(id,'base')
 trial=raw.replace(' style="color:var(--tone)"','').replace('  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }\n','').replace('background:var(--tint);','')
 print(id,count(raw)-count(trial))

