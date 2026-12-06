"""Credit Toggle changes to the robot touching the Toggle when it changed."""
import glob, os, collections
from localtog import load
from feat import *
TOGF={'N':(0,1780),'E':(1780,0),'S':(0,-1780),'W':(-1780,0)}
def field_xy(r):
    x,y=r['x'].astype(float),r['y'].astype(float)
    if r['alliance']=='blue': x,y=-x,-y
    ok=~np.isnan(x)
    if ok.mean()<0.5: return None
    return np.interp(T,T[ok],x[ok]),np.interp(T,T[ok],y[ok])
def changes(i, tog):
    m=TL[i]; P=[(r['team'],r['alliance'],field_xy(r)) for r in m['robots']]
    P=[p for p in P if p[2] is not None]
    out=[]
    for q,tg in tog.items():
        if tg['vis']<0.6: continue
        s=[(t,c) for t,c in tg['series'] if t<=120 and c in('red','blue','yellow')]
        cs=[]
        for t,c in s:
            if not cs or cs[-1][1]!=c: cs.append((t,c))
        tx,ty=TOGF[q]
        for k in range(1,len(cs)):
            t,c=cs[k]; prev=cs[k-1][1]
            w=(T>=t-2.5)&(T<=t+0.5)
            best=None
            for team,al,(x,y) in P:
                dd=np.hypot(x[w]-tx,y[w]-ty).min() if w.any() else 9e9
                if dd<900 and (best is None or dd<best[0]): best=(dd,team,al)
            final = k==len(cs)-1
            out.append(dict(q=q,t=t,frm=prev,to=c,team=best[1] if best else None,al=best[2] if best else None,quad=QC[q],final=final,auton=t<=15))
    return out
