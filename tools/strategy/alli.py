import pickle
from common import *
RF = pickle.load(open('/home/claude/work/strat/robotfeats.pkl', 'rb'))
def alliances():
    rows = []
    for i, fs in RF.items():
        m = TL[i]; d = rd(m)
        if d is None: continue
        A = {a: [f for f in fs if f['alliance'] == a] for a in ('red', 'blue')}
        if len(A['red']) != 2 or len(A['blue']) != 2: continue
        for a, o in (('red', 'blue'), ('blue', 'red')):
            sg = 1 if a == 'red' else -1
            rows.append(dict(id=i, ev=m['event'], elim=m['elim'], al=a, d=sg * d, mar=sg * (m['rs'] - m['bs']),
                             win=1.0 if sg * (m['rs'] - m['bs']) > 0 else 0.5 if m['rs'] == m['bs'] else 0.0,
                             rsum=sum(m['rate'][:2]) if a == 'red' else sum(m['rate'][2:]),
                             osum=sum(m['rate'][2:]) if a == 'red' else sum(m['rate'][:2]),
                             me=A[a], opp=A[o], sig=m['event'] in SIG, local=m['event'] in LOCAL))
    return rows
def paired_effect(rows, fn, B=400, seed=0):
    """margin ~ K*d + b*(fn(me)-fn(opp)), using each match once (red rows)."""
    rr = [r for r in rows if r['al'] == 'red']
    X = np.array([[r['d'], fn(r['me']) - fn(r['opp'])] for r in rr], float); y = np.array([r['mar'] for r in rr], float)
    b = np.linalg.lstsq(X, y, rcond=None)[0]
    rng = np.random.default_rng(seed); bs = []
    for _ in range(B):
        k = rng.integers(0, len(y), len(y)); bs.append(np.linalg.lstsq(X[k], y[k], rcond=None)[0][1])
    lo, hi = np.percentile(bs, [5, 95])
    return round(b[1], 1), round(lo, 1), round(hi, 1), len(y)
