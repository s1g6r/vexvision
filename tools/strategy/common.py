import pickle, json, numpy as np
TL = pickle.load(open('/home/claude/work/strat/timelines.pkl', 'rb'))
OFF = json.load(open('/home/claude/vexvision/site2/data/official.json'))
K = 1.33; LOGK = 0.0403
QC = {'N': 'blue', 'E': 'blue', 'S': 'red', 'W': 'red'}
SIG = {'Speedway Signature', 'Highlander Summit Signature', 'Great Planes Signature', 'One World Signature',
       'Smoky Mountain Forge Signature', 'Harbor Havoc Signature', 'Mall of America Signature', 'GHOST Halloween Spotlight'}
LOCAL = {'Illini Cornfield Clash Jr. (Fall 2026)', 'Great Lakes #1', 'Lake Park', 'Niles', 'The Silk Road Link'}
def rd(m):
    r = m['rate']
    return None if None in r else r[0] + r[1] - r[2] - r[3]
def end_colour(tg, tmax=119):
    s = [c for t, c in tg['series'] if t <= tmax]
    return s[-1] if s else None
def last_change(tg, tmax=119):
    s = [(t, c) for t, c in tg['series'] if t <= tmax]
    return s[-1][0] if len(s) >= 2 else None
def ols(X, y):
    X = np.asarray(X, float); y = np.asarray(y, float)
    b = np.linalg.lstsq(X, y, rcond=None)[0]
    return b
def boot(X, y, B=500, seed=0, groups=None):
    X = np.asarray(X, float); y = np.asarray(y, float)
    rng = np.random.default_rng(seed); n = len(y); bs = []
    for _ in range(B):
        i = rng.integers(0, n, n); bs.append(np.linalg.lstsq(X[i], y[i], rcond=None)[0])
    return np.percentile(bs, [5, 95], axis=0)
import collections as _c
def _reliable():
    c = _c.defaultdict(_c.Counter)
    for i, m in TL.items():
        for q, tg in m['toggles'].items():
            if tg['vis'] < 0.5: continue
            s = [cc for t, cc in tg['series'] if t <= 15]
            if not s: continue
            v = s[-1]
            c[(m['event'], q)]['other' if v in ('red', 'blue') and v != QC[q] else 'ok'] += 1
    return {k for k, v in c.items() if sum(v.values()) >= 10 and v['other'] / sum(v.values()) <= 0.15}
RELIABLE = _reliable()
def good_toggle(m, q, tg):
    return tg['vis'] >= 0.5 and (m['event'], q) in RELIABLE
