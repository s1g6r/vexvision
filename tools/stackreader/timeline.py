"""Stack contents through the whole match: every 2 seconds, find the Goals, cut the strip above each one and read it.
Writes /home/claude/work/stacks/timeline/<match>.json: {"t": [stream seconds], "goals": {goal: [[r, b, y] or null per t]}}."""
import sys, os, json, subprocess, numpy as np, cv2, torch, glob
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
import end_state as E
from stackreader.crops import strip, TALL
from stackreader.train import Net, to_t
from stackreader.apply import load, predict, MODELS
OUT = "/home/claude/work/stacks/timeline"
W, H_ = 1280, 720

def frames(clip, t0, t1, fps):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t0:.2f}", "-i", clip, "-t", f"{t1 - t0:.2f}", "-vf", f"fps={fps},scale={W}:{H_}",
                          "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True).stdout
    n = len(raw) // (W * H_ * 3)
    for k in range(n):
        yield t0 + (k + 0.5) / fps, np.frombuffer(raw[k * W * H_ * 3:(k + 1) * W * H_ * 3], np.uint8).reshape(H_, W, 3)

def run(mid, net, fps=0.5, sig=None):
    """sig: optional (models for standard strips, models for tall strips) tuned on Signature streams; their averaged
    reading is stored as goals_sig beside the usual one."""
    P = json.load(open(f"{E.RAW}/{mid}.json")); clip = next(f"{d}/{mid}.mp4" for d in E.CLIPS if os.path.exists(f"{d}/{mid}.mp4"))
    cal = [(tt, np.array(h)) for tt, h in P["cal_log"]]; ts = np.array([x for x, _ in cal])
    segs = [(P["t_start"], P["t_start"] + 16)] if P.get("t_start") is not None else []
    segs.append((P["t_driver"], P["t_driver"] + 108))
    T, G, GS = [], {}, {}
    for a, b in segs:
        for t, img in frames(clip, a, b, fps):
            j = int(np.argmin(abs(ts - t)))
            if abs(ts[j] - t) > 2.5:
                continue
            found = E.match_goals(E.detector()(img), cal[j][1])
            names = list(found)
            if names:
                p = predict(net, to_t([strip(img, found[g], E.cam_v(mid)) for g in names]))
                if sig:
                    ps = (predict(sig[0], to_t([strip(img, found[g], E.cam_v(mid)) for g in names])) +
                          predict(sig[1], to_t([strip(img, found[g], E.cam_v(mid), TALL) for g in names]))) / 2
            i = len(T); T.append(round(t, 2))
            for g in E.F.GOAL_BY_NAME if hasattr(E.F, "GOAL_BY_NAME") else [g.name for g in E.F.GOALS]:
                G.setdefault(g, [None] * i)
            for g in G:
                G[g].append([round(float(v), 2) for v in p[names.index(g)]] if g in names else None)
                if sig:
                    GS.setdefault(g, [None] * i).append([round(float(v), 2) for v in ps[names.index(g)]] if g in names else None)
    os.makedirs(OUT, exist_ok=True)
    out = {"t": T, "goals": G}
    if sig: out["goals_sig"] = GS
    json.dump(out, open(f"{OUT}/{mid}.json", "w"))

if __name__ == "__main__":
    torch.set_num_threads(1)
    net = load(os.environ.get("MODEL", MODELS))
    ids = sys.argv[1:] or sorted(json.load(open(E.OUT)))
    for mid in ids:
        if os.path.exists(f"{OUT}/{mid}.json") and not os.environ.get("FORCE"):
            continue
        try:
            run(mid, net)
        except Exception as e:
            print(mid, "failed", e, flush=True)
    print("done", len(glob.glob(f"{OUT}/*.json")))
