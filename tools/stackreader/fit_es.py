"""Explain official alliance scores from the end-of-match reading. Held out by match."""
import json, sys, os, numpy as np
sys.path.insert(0, '/home/claude/vexvision')
from vexvision import field as F
D = json.load(open('/home/claude/vexvision/data/strategy/end_state.json'))
MR = json.load(open('/home/claude/work/truth/midread.json')) if os.path.exists('/home/claude/work/truth/midread.json') else {}
O = json.load(open('/home/claude/vexvision/site2/data/official.json'))['matches']
NORM = float(sys.argv[1]) if len(sys.argv) > 1 else 0
Q = {g.name: g.quadrant for g in F.GOALS}; KIND = {g.name: g.kind for g in F.GOALS}
def toggles(v, minpx=150):
    out = {}
    for q, t in v['toggles'].items():
        r, b = t['red'], t['blue']
        out[q] = 'red' if r > max(minpx, 2 * b) else 'blue' if b > max(minpx, 2 * r) else None
    return out
def mid_count(m, t_end_rel, slack=230):
    P = json.load(open(f'/home/claude/work/raw/{m}.json')); c = {'red': 0, 'blue': 0}
    for r in P['robots']:
        pts = [p for p in r['path'] if t_end_rel - 0.5 <= p[0] <= t_end_rel + 1.5]
        if pts and np.median([abs(p[1]) + abs(p[2]) for p in pts]) <= F.MIDFIELD_R + slack: c[r['alliance']] += 1
    return c
def feats(m, v, bands=(0, 1, 2, 3)):
    P = json.load(open(f'/home/claude/work/raw/{m}.json'))
    tg = toggles(v); mc = mid_count(m, P['t_driver'] + 105 - P['t_start'])
    mr = MR.get(m, {'red': 0, 'blue': 0, 'unk': 0})
    rows = {}
    for a, o in (('red', 'blue'), ('blue', 'red')):
        ai = 0 if a == 'red' else 1
        own = yo = yl = yn = 0.0
        for g, gv in v['goals'].items():
            z = np.array(gv['z'])[list(bands)] * (NORM / max(gv.get('box_h') or 30, 12) ** 2 if NORM else 1)
            q = Q[g]
            owner = (a if mc[a] > mc[o] else o if mc[o] > mc[a] else None) if q == 'mid' else tg.get(q)
            col = z[:, ai].sum(); yel = z[:, 2].sum()
            own += col
            if owner == a: yo += yel
            elif owner == o: yl += yel
            else: yn += yel
        bz = v.get('bonus', {})
        if a in bz and o in bz: bp = 12 if bz[a] and not bz[o] else 6 if bz[a] and bz[o] else 0
        elif a in bz: bp = (12 if not bz.get(o, False) else 6) if bz[a] else 0
        elif o in bz: bp = 0 if bz[o] else 12
        else: bp = 5
        rows[a] = dict(own=own, yo=yo, yl=yl, yn=yn, mid=mc[a], omid=mc[o], tog=sum(1 for x in tg.values() if x == a), bonus=bp, mr=mr[a] + 0.5 * mr['unk'])
    return rows
X, Y, M = [], [], []
for m, v in D.items():
    off = O.get(m)
    if not off or off.get('rs') is None: continue
    for a, r in feats(m, v).items():
        X.append([r['own'], r['yo'], r['mid'], r['tog'], r['bonus'], 1, r['mr']]); Y.append(off['rs' if a == 'red' else 'bs']); M.append(m)
X, Y, M = np.array(X, float), np.array(Y, float), np.array(M)
def evaluate(cols, name):
    Xs = X[:, cols]; pr = np.zeros_like(Y)
    for m in set(M):
        tr = M != m; c, *_ = np.linalg.lstsq(Xs[tr], Y[tr], rcond=None); pr[~tr] = Xs[~tr] @ c
    c, *_ = np.linalg.lstsq(Xs, Y, rcond=None)
    print(f'{name:28s} held-out r = {np.corrcoef(pr, Y)[0,1]:.2f}  MAE = {np.mean(abs(pr-Y)):.1f}  coefs {np.round(c, 2)}')
print(len(Y), 'alliance-matches; official mean', Y.mean().round(), 'sd', Y.std().round())
evaluate([5], 'constant'); evaluate([4, 5], 'bonus read')
evaluate([3, 5], 'toggles owned')
evaluate([2, 5], 'robots in Midfield')
evaluate([1, 5], 'yellow in owned quadrants')
evaluate([0, 5], 'own colour')
evaluate([0, 1, 2, 3, 4, 5], 'all')
evaluate([0, 1, 2, 3, 5], 'all but bonus')
evaluate([6, 5], 'robots in Midfield (detected)')
evaluate([0, 1, 6, 3, 4, 5], 'all, detected Midfield')
ev = np.array([m[:2] for m in M])
evaluate([3, 4, 2, 5], 'no Goal reading')
for e in ('cc', 'gl'):
    k = ev == e; Xs = X[k][:, [0, 1, 2, 3, 4, 5]]; Yk = Y[k]; Mk = M[k]; pr = np.zeros_like(Yk)
    for m in set(Mk):
        tr = Mk != m; c, *_ = np.linalg.lstsq(Xs[tr], Yk[tr], rcond=None); pr[~tr] = Xs[~tr] @ c
    print(e, k.sum(), 'held-out r = %.2f MAE %.1f' % (np.corrcoef(pr, Yk)[0, 1], np.mean(abs(pr - Yk))))
