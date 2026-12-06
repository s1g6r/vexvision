import pickle
from feat import *
R = {}
for i, m in TL.items():
    out = []
    for r in m['robots']:
        if r['seen_share'] < 0.5: continue
        res = robot_feats(r)
        if res is None: continue
        f, x, y = res
        f.update(team=r['team'] if r['conf'] >= 0.75 else None, alliance=r['alliance'], conf=r['conf'])
        out.append(f)
    R[i] = out
pickle.dump(R, open('robotfeats.pkl', 'wb'))
print(sum(len(v) for v in R.values()), 'robot-matches;', sum(1 for v in R.values() if sum(f['alliance']=='red' for f in v)==2 and sum(f['alliance']=='blue' for f in v)==2), 'complete matches')
