import glob, os, collections
from localtog import load
from common import *
ids=[os.path.basename(p)[:-5] for p in glob.glob('/home/claude/work/strat/tr/out/*.json')]
auto=collections.defaultdict(collections.Counter); rows=[]; steals=[]
for i in ids:
    if i not in TL: continue
    m=TL[i]; lt=load(i); d=rd(m)
    for q,tg in lt.items():
        if tg['vis']<0.6: continue
        s=[c for t,c in tg['series'] if t<=15]
        if s: auto[(i[:2],q)]['other' if s[-1] in('red','blue') and s[-1]!=QC[q] else s[-1] if s[-1]!=QC[q] else 'own']+=1
        e=end_colour(tg,120)
        if not e: continue
        own=QC[q]; sg=1 if own=='red' else -1
        k='kept' if e==own else 'stolen' if e in('red','blue') else 'neutral'
        rows.append(dict(i=i,q=q,k=k,d=None if d is None else sg*d,mar=sg*(m['rs']-m['bs']),lc=last_change(tg,120)))
for k in sorted(auto): print(k, dict(auto[k]))
print(collections.Counter(r['k'] for r in rows), len(set(r['i'] for r in rows)),'matches')
for lab in ('kept','stolen','neutral'):
    g=[r for r in rows if r['k']==lab and r['d'] is not None]
    if g: print(lab,len(g),'owner won',np.mean([r['mar']>0 for r in g]).round(2),'exp',np.mean([1/(1+np.exp(-LOGK*r['d'])) for r in g]).round(2),'resid',np.mean([r['mar']-K*r['d'] for r in g]).round(1))
st=[r['lc'] for r in rows if r['k']=='stolen' and r['lc']]
if st: print('stolen last change pct',np.percentile(st,[25,50,75]).round(0),'last20',np.mean(np.array(st)>=100).round(2))
