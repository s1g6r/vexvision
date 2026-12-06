"""The last-seconds planner (site2/js/strategy.js) in Python, swept over setups to find rules of thumb."""
import json, itertools, math, collections
import pathlib, sys
PARK_P = float(sys.argv[1]) if __name__ == '__main__' and len(sys.argv) > 1 else 1.0   # how often parking works, e.g. 0.6
S = json.load(open(pathlib.Path(__file__).resolve().parents[2] / 'site2/data/strategy.json'))
PARK_USUAL = next((h['common'] for h in S['habits'] if h['key']=='park'), 0.15)   # how often tracked robots end parked
TB = S['trip_success']['by_time']; RT = S['retakes']
def flip(left):
    b = TB[2 if left <= 25 else 1]; return (b['took']/b['trips'])*(b['held']/max(1,b['took']))
def back(left):
    return RT[0 if left > 45 else 1 if left > 20 else 2]['back']
OWN = {'far': False, 'far_r': False, 'mine_b': True, 'mine_l': True}
def val(s):
    v = sum(10*y*(1 if c=='Y' else -1 if c=='T' else 0) for c,y in s['q'].values())
    d = s['me']-s['them']; return v + 10*s['cy']*(d>0)-10*s['cy']*(d<0) + 8*d
def moves(s, side):
    out=[]; mine='Y' if side=='us' else 'T'
    for k,(c,y) in s['q'].items():
        if c==mine or not y: continue
        home = OWN[k] if side=='us' else not OWN[k]
        out.append((('back' if home else 'flip')+':'+k, back(s['left']) if home else flip(s['left']), ('q',k,mine)))
    for k,(c,y) in s['q'].items():   # guarding a Toggle you have: a steal against it works about half as often
        home = OWN[k] if side=='us' else not OWN[k]
        if home and c==mine and y: out.append(('guard:'+k, 1.0, ('guard', k)))
    return out
def with_parks(jobs, free, side):   # parking is the last move: any robot not guarding can also park in the last seconds
    can = free - sum(1 for m in jobs if m[2][0]=='guard')
    return [tuple(jobs) + tuple(('park', PARK_P, ('park', side)) for _ in range(n)) for n in range(can+1)]
G = S.get('guard') or {}
GF = G['guarded_threat']['lost']/G['open_threat']['lost'] if G.get('guarded_threat') and G.get('open_threat') else 0.55
def guarded(A, B):
    g={m[2][1] for m in A if m[2][0]=='guard'}
    return [(m[0], m[1]*GF, m[2]) if m[2][0]=='q' and m[2][1] in g else m for m in B]
def combos(mv, free):
    res=[()]
    for n in range(1, free+1):
        res += list(itertools.combinations(mv, n))
    return res
def apply(t, m):
    a=m[2]
    if a[0]=='q': t['q'][a[1]]=(a[2], t['q'][a[1]][1])
    elif a[0]=='guard': pass
    elif a[1]=='us': t['me']+=1
    else: t['them']+=1
Phi=lambda z: 0.5*(1+math.erf(z/math.sqrt(2)))
def ev(s,P0,Q0):
    P=guarded(Q0,P0); Q=guarded(P0,Q0)
    base=val(s); sd=6+0.3*s['left']; fu=2-s['me']; ft=2-s['them']; al=list(P)+list(Q); win=0
    for mask in range(1<<len(al)):
        t={**s,'q':dict(s['q'])}; pr=1
        for i,m in enumerate(al):
            if mask>>i&1: pr*=m[1]; apply(t,m)
            else: pr*=1-m[1]
        if pr==0: continue
        late=max(0,1-5/s['left'])
        def scoring(A, free):
            jobs=[m for m in A if m[0]!='park']; parks=len(A)-len(jobs); idle=sum(1 for m in jobs if m[2][0]!='guard')
            ps=max(0, parks-idle); return free-len(jobs)-ps+ps*late
        fin=s['margin']+val(t)-base+scoring(P,fu)*s['score']-scoring(Q,ft)*s['score']
        win+=pr*Phi(fin/sd)
    return win
def best(s, answer):
    th=[q for J in combos(moves(s,'them'), 2-s['them']) for q in with_parks(J, 2-s['them'], 'them')]
    out=[]
    for P in [p_ for J in combos(moves(s,'us'), 2-s['me']) for p_ in with_parks(J, 2-s['me'], 'us')]:
        usual=tuple(('park', PARK_USUAL*PARK_P, ('park','them')) for _ in range(2-s['them']))
        w=ev(s,P,usual) if not answer else min(min(ev(s,P,Q) for Q in th), ev(s,P,usual))
        out.append((w,P))
    out.sort(key=lambda x:-x[0]); return out[0]
def kind(P):
    ks=sorted(m[0].split(':')[0] for m in P if m[0]!='park'); pk=sum(m[0]=='park' for m in P)
    return ('+'.join(ks) if ks else 'score') + (f' then park x{pk}' if pk else '')
tab=collections.defaultdict(collections.Counter)
for left in (30,15):
  for answer in (False,True):
    for margin in range(-40,41,10):
      for cy in (0,2,4):
        for y1,y2 in ((1,1),(2,3),(4,4)):
          s={'margin':margin,'left':left,'score':round(left*70/240),'cy':cy,'me':0,'them':0,'q':{'far':('T',y1),'far_r':('T',y2),'mine_b':('Y',y1),'mine_l':('Y',y2)}}
          w,P=best(s,answer)
          tab[(left,answer,margin)][kind(P)]+=1
for k in sorted(tab): print(k, dict(tab[k].most_common(3)))
