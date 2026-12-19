"""How much each kind of stream undercounts Pins. For every alliance with an official score:
(official score minus Midfield and bonus points read) / (Pin points read at the buzzer), per stream kind.
Used to put credited scoring from different cameras on one scale before teams are ranked against each other."""
import json, sys, os, glob, io, contextlib, numpy as np
sys.argv = ['x', '0']; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
with contextlib.redirect_stdout(io.StringIO()):
    import fit_es as B
    sys.argv = ['x']
    import check_sig as CS
S = json.load(open('/home/claude/vexvision/data/strategy/stacks.json'))
def kind(m): return m[:2] if m[:2] in ('cc', 'gl') else 'sig'
acc = {}
def add(m, pins, rest, off): acc.setdefault(kind(m), []).append((pins, off - rest))
for m, v in B.D.items():
    o = B.O.get(m)
    if not o or o.get('rs') is None or m not in S: continue
    P = json.load(open(f'/home/claude/work/raw/{m}.json')); tg = B.toggles(v); mc = B.mid_count(m, P['t_driver'] + 105 - P['t_start']); fe = B.feats(m, v)
    for a, oo in (('red', 'blue'), ('blue', 'red')):
        ai = 0 if a == 'red' else 1; own = yo = 0
        for g, (r, b, y) in S[m].items():
            if r is None: continue
            q = B.Q[g]; ow = (a if mc[a] > mc[oo] else oo if mc[oo] > mc[a] else None) if q == 'mid' else tg.get(q)
            own += (r, b)[ai]; yo += y if ow == a else 0
        add(m, 5 * own + 10 * yo, 8 * fe[a]['mid'] + fe[a]['bonus'], o['rs' if a == 'red' else 'bs'])
for r in CS.R:          # Signature rows: official, local models, Signature-tuned, no Goal reading
    acc.setdefault('sig', []).append((r[2] - r[3], r[0] - r[3]))
out = {}
for k, v in acc.items():
    v = np.array(v); out[k] = round(float(v[:, 1].mean() / v[:, 0].mean()), 2)
    print(k, len(v), 'alliances: scale', out[k])
json.dump(out, open('/home/claude/vexvision/data/strategy/credit_scale.json', 'w'))
