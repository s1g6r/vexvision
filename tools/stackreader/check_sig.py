"""Signature matches: does the Signature-tuned reading explain official scores better than the local models?
Reads the Mac's raw output folder (timelines hold both readings), uses the end-of-match frames
(the last samples, after the buzzer) and the buzzer reading (Toggles, Midfield, bonus). Rules only, no fitting."""
import json, sys, os, glob, numpy as np
sys.argv = sys.argv[:1] + ['0'] + sys.argv[1:]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fit_es as B
SRC = sys.argv[2] if len(sys.argv) > 2 else '/home/claude/work/macout2/out'
def end_read(t, key):
    ts = t['t']; i = [k for k, x in enumerate(ts) if x >= ts[-1] - 2.5] or [len(ts) - 1]
    out = {}
    for g, v in t[key].items():
        vv = [v[k] for k in i if v[k] is not None]
        if vv: out[g] = np.mean(vv, 0)
    return out
rows = []
for f in glob.glob(f'{SRC}/*.end.json'):
    m = os.path.basename(f)[:-9]; off = B.O.get(m)
    if not off or off.get('rs') is None: continue
    if not os.path.exists(f'{SRC}/{m}.json'): continue
    e = json.load(open(f)); t = json.load(open(f'{SRC}/{m}.json'))
    if 'error' in e or 'goals_sig' not in t: continue
    P = json.load(open(f'/home/claude/work/raw/{m}.json'))
    tg = B.toggles(e); mc = B.mid_count(m, P['t_driver'] + 105 - P['t_start'])
    fe = B.feats(m, e)
    for a, o in (('red', 'blue'), ('blue', 'red')):
        ai = 0 if a == 'red' else 1; r = [off['rs' if a == 'red' else 'bs']]
        for key in ('goals', 'goals_sig'):
            own = yo = 0.0
            for g, (rr, bb, yy) in end_read(t, key).items():
                q = B.Q[g]; owner = (a if mc[a] > mc[o] else o if mc[o] > mc[a] else None) if q == 'mid' else tg.get(q)
                own += (rr, bb)[ai]; yo += yy if owner == a else 0
            r.append(5 * own + 10 * yo + 8 * fe[a]['mid'] + fe[a]['bonus'])
        r.append(8 * fe[a]['mid'] + fe[a]['bonus'])
        rows.append(r)
R = np.array(rows)
print(len(R), 'alliance-matches; official mean %.0f' % R[:, 0].mean())
for k, name in ((3, 'no Goal reading'), (1, 'local models'), (2, 'Signature-tuned')):
    print(f'{name:18s} r = {np.corrcoef(R[:, k], R[:, 0])[0, 1]:.2f}   read mean {R[:, k].mean():.0f}')
