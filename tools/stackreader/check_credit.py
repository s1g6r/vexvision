import json, sys, os, numpy as np, collections, glob
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from stackreader import credit as C
O = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../site2/data/official.json')))
res = {os.path.basename(f)[:-5]: C.credit_match(os.path.basename(f)[:-5]) for f in glob.glob(f'{C.TL}/*.json')}
tot = collections.Counter(); none = 0; allh = 0
per = collections.defaultdict(list)
for m, cr in res.items():
    P = json.load(open(f'{C.RAW}/{m}.json'))
    teams = {t: a for a in ('red', 'blue') for t in P['teams'].get(a, [])}
    for who, o in cr.items():
        h = o['r'] + o['b'] + o['y']; allh += h
        if who == '_none' or who not in teams: none += h; continue
    for t, a in teams.items():
        o = cr.get(t, {'r': 0, 'b': 0, 'y': 0})
        own = o['r'] if a == 'red' else o['b']
        per[t].append((own, o['y']))
print(len(res), 'matches; share of rises with no robot near:', round(none / max(allh, 1e-9), 2))
rows = []
for t, v in per.items():
    T = O['teams'].get(t)
    if len(v) < 3 or not T: continue
    rt = [e['rating'] for e in T['events'] if e.get('rating') is not None]
    if not rt: continue
    v = np.array(v); rows.append((np.mean(rt), v[:, 0].mean() * 5 + v[:, 1].mean() * 10, v.sum(1).mean()))
rows = np.array(rows)
print(len(rows), 'teams with 3+ matches: credited points vs season rating r = %.2f; halves r = %.2f' % (np.corrcoef(rows[:, 0], rows[:, 1])[0, 1], np.corrcoef(rows[:, 0], rows[:, 2])[0, 1]))
