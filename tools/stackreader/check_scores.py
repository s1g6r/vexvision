import json, sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.argv = ['x']
import fit_es as B
S = json.load(open('/home/claude/vexvision/data/strategy/stacks.json'))
X, Y, M = [], [], []
for m, v in B.D.items():
    off = B.O.get(m)
    if not off or off.get('rs') is None or m not in S: continue
    P = json.load(open(f'/home/claude/work/raw/{m}.json'))
    tg = B.toggles(v); mc = B.mid_count(m, P['t_driver'] + 105 - P['t_start'])
    base = B.feats(m, v)
    for a, o in (('red', 'blue'), ('blue', 'red')):
        ai = 0 if a == 'red' else 1
        own = yo = 0.0
        for g, (r, b, y) in S[m].items():
            q = B.Q[g]; owner = (a if mc[a] > mc[o] else o if mc[o] > mc[a] else None) if q == 'mid' else tg.get(q)
            own += (r, b)[ai]
            if owner == a: yo += y
        f = base[a]
        X.append([own, yo, f['mid'], f['tog'], f['bonus'], 1, f['own'], f['yo']]); Y.append(off['rs' if a == 'red' else 'bs']); M.append(m)
X, Y, M = np.array(X, float), np.array(Y, float), np.array(M)
def ev(cols, name):
    Xs = X[:, cols]; pr = np.zeros_like(Y)
    for m in set(M):
        tr = M != m; c, *_ = np.linalg.lstsq(Xs[tr], Y[tr], rcond=None); pr[~tr] = Xs[~tr] @ c
    c, *_ = np.linalg.lstsq(Xs, Y, rcond=None)
    print(f'{name:34s} held-out r = {np.corrcoef(pr, Y)[0,1]:.2f}  MAE = {np.mean(abs(pr-Y)):.1f}  coefs {np.round(c, 2)}')
    return pr
print(len(Y))
ev([3, 2, 4, 5], 'no Goal reading')
ev([6, 7, 2, 3, 4, 5], 'pixel Goal reading')
ev([0, 1, 2, 3, 4, 5], 'stack reader')
pr = ev([0, 1, 2, 3, 4, 5, 6, 7], 'both')
# rules-only, nothing fitted: 5 own + 10 owned yellow + 8 Midfield + bonus
rule = 5 * X[:, 0] + 10 * X[:, 1] + 8 * X[:, 2] + X[:, 4]
print('rules only (no fitting): r = %.2f, mean official %.0f vs read %.0f' % (np.corrcoef(rule, Y)[0, 1], Y.mean(), rule.mean()))
