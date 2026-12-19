"""Bring the Mac's Signature stack readings into the cloud copies: timelines (shifted back to the clip times the
match analyses use) into the timeline folder, buzzer readings into data/strategy/end_state_sig.json."""
import sys, os, json, glob
RAW = "/home/claude/work/raw"; TL = "/home/claude/work/stacks/timeline"
SRC = sys.argv[1] if len(sys.argv) > 1 else "/mnt/user-data/uploads/vexvisionstuff/macjob/stackjob/out"
ES = "/home/claude/vexvision/data/strategy/end_state_sig.json"
es = json.load(open(ES)) if os.path.exists(ES) else {}
n = 0
for f in glob.glob(f"{SRC}/*.end.json"):
    mid = os.path.basename(f)[:-9]
    tf = f"{SRC}/{mid}.json"
    try:
        e = json.load(open(f))
    except Exception:
        continue
    if "error" in e or not os.path.exists(tf):
        continue
    if not os.path.exists(f"{RAW}/{mid}.json"):
        continue                               # no match reading here (e.g. after a workspace reset): nothing to line up with
    P = json.load(open(f"{RAW}/{mid}.json"))
    off = max(0.0, P["t_start"] - 3)          # the Mac's clip started 3 s before autonomous
    t = json.load(open(tf)); t["t"] = [round(x + off, 2) for x in t["t"]]
    if "goals_sig" in t:                       # the Signature-tuned reading is the one to use for these streams
        t["goals_v12"] = t["goals"]; t["goals"] = t.pop("goals_sig")
    json.dump(t, open(f"{TL}/{mid}.json", "w")); es[mid] = e; n += 1
json.dump(es, open(ES, "w"))
print(n, "matches imported;", len(es), "Signature buzzer readings in all")
