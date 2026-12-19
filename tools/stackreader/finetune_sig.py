"""Teach the stack reader Signature broadcasts too: hand-labelled Signature strips (5 folds split by match) plus all
the local labels, starting from the rendered-practice model. Prints held-out agreement on the Signature labels.
Usage: python finetune_sig.py <crop: img|img_std> [out.pt]"""
import sys, os, json, numpy as np, torch, cv2
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from stackreader.finetune import fit, predict
from stackreader.train import make
LOC = "/home/claude/work/stacks"; SIG = "/home/claude/work/stacks_sig"
def load(root, sub, labels="labels.json", index="index.json"):
    L = json.load(open(f"{root}/{labels}")); idx = json.load(open(f"{root}/{index}")); ks = sorted(L)
    return (np.stack([cv2.imread(f"{root}/{sub}/{k}.png") for k in ks]), np.array([L[k] for k in ks], np.float32), np.array([idx[k]["match"] for k in ks]))
if __name__ == "__main__":
    torch.set_num_threads(2)
    sub = sys.argv[1] if len(sys.argv) > 1 else "img_std"; out = sys.argv[2] if len(sys.argv) > 2 else None
    Xl, Yl, _ = load(LOC, "img"); Xs, Ys, Ms = load(SIG, sub)
    um = sorted(set(Ms)); rng = np.random.default_rng(3); rng.shuffle(um); fold = {m: i % 5 for i, m in enumerate(um)}; F = np.array([fold[m] for m in Ms])
    Xsim, Ysim = make(6000, 9)
    P = np.zeros_like(Ys)
    for f in ([] if os.environ.get("FINAL_ONLY") else range(5)):
        tr, te = F != f, F == f
        # Signature strips twice, so they aren't drowned out by the larger local set
        net = fit("models/stackreader_sim.pt", np.concatenate([Xl, Xs[tr], Xs[tr]]), np.concatenate([Yl, Ys[tr], Ys[tr]]), Xsim, Ysim, epochs=20, seed=f)
        P[te] = predict(net, Xs[te])
    if not os.environ.get("FINAL_ONLY"): print(f"{sub}: Signature held-out corr r/b/y {[round(float(np.corrcoef(P[:, j], Ys[:, j])[0, 1]), 2) for j in range(3)]}  MAE {np.abs(P - Ys).mean(0).round(2)}  mean {P.mean(0).round(2)} vs {Ys.mean(0).round(2)}", flush=True)
    if out:
        net = fit("models/stackreader_sim.pt", np.concatenate([Xl, Xs, Xs]), np.concatenate([Yl, Ys, Ys]), Xsim, Ysim, epochs=20, seed=11)
        torch.save(net.state_dict(), out); print("saved", out)
