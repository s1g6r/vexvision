from feat import *
import sys
TOGF={'N':(0,1780),'E':(1780,0),'S':(0,-1780),'W':(-1780,0)}
def zone(x,y):
    if np.isnan(x): return '?'
    if near(np.array([x]),np.array([y]),'far_tog')[0]: return 'X'
    if near(np.array([x]),np.array([y]),'own_tog')[0]: return 'T'
    if abs(x)+abs(y)<=609.6: return 'M'
    if near(np.array([x]),np.array([y]),'own_goal')[0]: return 'G'
    if near(np.array([x]),np.array([y]),'opp_goal')[0]: return 'P'
    if near(np.array([x]),np.array([y]),'own_neut')[0]: return 'n'
    if near(np.array([x]),np.array([y]),'far_neut')[0]: return 'f'
    return 'F' if x+y>0 else 'o'
def story(i, step=2.0):
    m=TL[i]
    print(i, m['event'], m['match'], m['red'], m['rs'], m['blue'], m['bs'], 'ratings', m['rate'])
    idx=np.arange(0,len(T),int(step/0.5))
    print('clock     ', ''.join(('|' if T[k]%10==0 else ' ') for k in idx))
    for r in m['robots']:
        x,y=r['x'].astype(float),r['y'].astype(float)
        print(f"{r['alliance'][:1]} {str(r['team']):7s} ", ''.join(zone(x[k],y[k]) for k in idx))
    for q,tg in m['toggles'].items():
        if tg['vis']<0.3: continue
        s=tg['series']; line=''
        for k in idx:
            t=T[k]; c=[c for tt,c in s if tt<=t]; line+= {'red':'r','blue':'b','yellow':'y','split':'s'}.get(c[-1] if c else None,'.')
        print(f"tog {q}({QC[q][0]}) ", line, 'vis',tg['vis'])
    if m['live']: print('live', [(x[0],x[3],x[4]) for x in m['live'] if x[1]=='driver'][::4])
    print('flips', [(e['t'],e['team'],e['q'],e['to']) for e in m['flips']])
if __name__=='__main__':
    for i in sys.argv[1:]: story(i); print()
