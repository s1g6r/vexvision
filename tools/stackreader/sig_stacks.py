"""Buzzer readings for Signature matches, in stacks.json's form ({match: {Goal: [red, blue, yellow]}}), from the
timelines the Mac wrote (the samples in the last 2.5 s, after the buzzer). Written to data/strategy/stacks_sig.json."""
import json, glob, os, numpy as np
TL = "/home/claude/work/stacks/timeline"
OUT = "/home/claude/vexvision/data/strategy/stacks_sig.json"
out = {}
for f in glob.glob(f"{TL}/*.json"):
    mid = os.path.basename(f)[:-5]
    if mid[:2] in ("cc", "gl"):
        continue
    t = json.load(open(f)); ts = t["t"]
    if "goals_v12" not in t:                       # read before the Signature-tuned models: skip
        continue
    idx = [k for k, x in enumerate(ts) if x >= ts[-1] - 2.5] or [len(ts) - 1]
    row = {}
    for g, v in t["goals"].items():
        vv = [v[k] for k in idx if v[k] is not None]
        if vv:
            row[g] = [round(float(x), 2) for x in np.mean(vv, 0)]
    if row:
        out[mid] = row
json.dump(out, open(OUT, "w"))
print(len(out), "Signature matches")
