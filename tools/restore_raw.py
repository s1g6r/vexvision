"""Rebuild the cloud's raw match readings (work/raw/<id>.json) from the Mac's perception logs, after the cloud
workspace is lost. Tracking is re-run from each perception log (AN.reason, seconds per match); robot names, which came
from later cross-match steps, are copied from the published replay by matching each track to the replay robot of the
same alliance with the closest path.  Usage: python -m tools.restore_raw PERC_DIR RAW_DIR"""
import sys, os, json, glob, numpy as np
from vexvision import analyze as AN
REP = "site2/data/replays"

def path_xy(p, mm):
    a = np.array(p, float)
    return a[:, 0], a[:, 1] * (1 if mm else 1000), a[:, 2] * (1 if mm else 1000)

def main(src, out):
    os.makedirs(out, exist_ok=True)
    files = {os.path.basename(f)[:-10]: f for f in glob.glob(os.path.join(src, "**", "*.perc.json"), recursive=True)}
    ok = named = 0
    for mid, f in sorted(files.items()):
        dst = os.path.join(out, mid + ".json")
        if os.path.exists(dst): ok += 1; continue
        try:
            P = json.load(open(f)); R = AN.reason(P)
        except Exception as e:
            print(mid, "failed:", e); continue
        if "robots" not in R: continue
        rp = os.path.join(REP, mid + ".json")
        if os.path.exists(rp):
            Rp = json.load(open(rp))
            if isinstance(Rp, dict) and Rp.get("robots"):
                T = np.arange(0, 120, 1.0)
                for r in R["robots"]:
                    t, x, y = path_xy(r["path"], True); best = None
                    for q in Rp["robots"]:
                        if q.get("alliance") != r["alliance"]: continue
                        tq, xq, yq = path_xy(q["path"], False)
                        d = np.median(np.hypot(np.interp(T, t, x) - np.interp(T, tq, xq), np.interp(T, t, y) - np.interp(T, tq, yq)))
                        if best is None or d < best[0]: best = (d, q)
                    if best and best[0] < 400:
                        q = best[1]
                        r["team"] = q.get("team") if q.get("named", True) and q.get("team") else r.get("team")
                        if q.get("named", True) and q.get("team"):
                            r["confidence"] = max(r.get("confidence") or 0, 0.9); named += 1
        json.dump(R, open(dst + ".tmp", "w"), default=float); os.replace(dst + ".tmp", dst); ok += 1
    print(ok, "matches restored,", named, "robots named from the replays")

if __name__ == "__main__":
    main(*sys.argv[1:3])
