import json, os
import numpy as np
from vexvision import events as E
from common import *
TOGF={'N':(0,1780),'E':(1780,0),'S':(0,-1780),'W':(-1780,0)}
TT = np.arange(0, 120.01, 0.5)
def _robots_field(m):
    out=[]
    for r in m['robots']:
        x,y=r['x'].astype(float),r['y'].astype(float)
        if r['alliance']=='blue': x,y=-x,-y
        out.append((x,y))
    return out
def load(i, clear=700.0, hold=1.5):
    p=f'/home/claude/work/strat/tr/out/{i}.json'
    if not os.path.exists(p) or i not in TL: return None
    o=json.load(open(p)); r=json.load(open(f'/home/claude/work/raw/{i}.json'))
    ts=r.get('t_start') or 0; td=(r.get('t_driver') or ts+15)-ts
    def clk(t): return t if t<=15 else (15.0 if t<td else 15+(t-td))
    R=_robots_field(TL[i])
    out={}
    for q,v in o.items():
        tx,ty=TOGF[q]
        ins=[]; tot=0
        for t,c,s,n in v:
            rel=t-ts
            if not (-2<=rel<=td+106) or (15<rel<td): continue
            k=clk(rel); tot+=1
            j=int(round(min(max(k,0),120)/0.5))
            dmin=min([np.hypot(x[j]-tx,y[j]-ty) for x,y in R if not np.isnan(x[j])] or [9e9])
            if dmin<clear: continue
            if c: ins.append((k,c))
        out[q]={'series':E.stable_series(ins,hold),'vis':round(len(ins)/max(1,tot),2),'n':len(ins)}
    return out
