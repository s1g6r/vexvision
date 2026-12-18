"""Run the stack reader over harvested strips: {match: {goal: [r, b, y] expected scoring halves}}."""
import sys, os, json, numpy as np, torch, cv2
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from stackreader.train import Net, to_t
MODELS = "models/stackreader.pt,models/stackreader_v2.pt"     # averaged: v1 (229 labels) and v2 (409 labels)

def load(models=MODELS):
    nets = []
    for m in models.split(","):
        n = Net(); n.load_state_dict(torch.load(m)); n.eval(); nets.append(n)
    return nets

def predict(nets, x):
    with torch.no_grad():
        return np.mean([((n(x).exp() + n(x.flip(3)).exp()) / 2).numpy() for n in nets], 0)

def run(model=MODELS, root="/home/claude/work/stacks", out="data/strategy/stacks.json"):
    nets = load(model)
    idx = json.load(open(f"{root}/index.json")); keys = sorted(idx); res = {}
    with torch.no_grad():
        for i in range(0, len(keys), 256):
            ks = keys[i:i + 256]; ims = [cv2.imread(f"{root}/img/{k}.png") for k in ks]
            x = to_t(ims); p = predict(nets, x)
            for k, v in zip(ks, p):
                res.setdefault(idx[k]["match"], {}).setdefault(idx[k]["goal"], []).append(v)
    # several frames after the buzzer: average what each saw
    res = {m: {g: [round(float(a), 2) for a in np.mean(vs, 0)] for g, vs in gs.items()} for m, gs in res.items()}
    json.dump(res, open(out, "w")); return res
if __name__ == "__main__":
    r = run(*(sys.argv[1:2] or []))
    L = json.load(open("/home/claude/work/stacks/labels.json")); idx = json.load(open("/home/claude/work/stacks/index.json"))
    P, T = [], []
    for k, v in L.items():
        P.append(r[idx[k]["match"]][idx[k]["goal"]]); T.append(v)
    P, T = np.array(P), np.array(T, float)
    print("hand-labelled strips", len(T), "MAE r/b/y", np.abs(P - T).mean(0).round(2), "corr", [round(np.corrcoef(P[:, j], T[:, j])[0, 1], 2) for j in range(3)])
