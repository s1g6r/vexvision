"""Teach the stack reader real stream strips: hand-labelled strips (5 folds split by match, so every strip is scored by
a model that never saw its match), mixed with rendered ones so it doesn't forget. Prints held-out agreement with the
hand labels, then trains on every label and saves the final model."""
import sys, os, json, numpy as np, torch, torch.nn as nn, cv2
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from stackreader.train import Net, to_t, make
ROOT = "/home/claude/work/stacks"

def aug(im, rng):
    im = im.astype(np.float32)
    im = im * rng.uniform(0.8, 1.2) + rng.normal(0, 8, 3)
    dx, dy = rng.integers(-3, 4), rng.integers(-4, 5)
    M = np.float32([[1, 0, dx], [0, 1, dy]]); im = cv2.warpAffine(im, M, (im.shape[1], im.shape[0]), borderMode=cv2.BORDER_REPLICATE)
    if rng.random() < 0.3: im = cv2.GaussianBlur(im, (0, 0), rng.uniform(0.5, 1.2))
    return np.clip(im, 0, 255).astype(np.uint8)

def fit(init, Xr, Yr, Xs, Ys, epochs=25, seed=0, lr=6e-4):
    torch.manual_seed(seed); rng = np.random.default_rng(seed)
    net = Net()
    if init: net.load_state_dict(torch.load(init))
    opt = torch.optim.AdamW(net.parameters(), lr, weight_decay=1e-4); loss_f = nn.PoissonNLLLoss(log_input=True)
    for e in range(epochs):
        net.train(); perm = rng.permutation(len(Xr))
        for i in range(0, len(perm), 32):
            b = perm[i:i + 32]; xs = [aug(Xr[j], rng) for j in b]; ys = list(Yr[b])
            if Xs is not None:
                k = rng.integers(0, len(Xs), 32); xs += list(Xs[k]); ys += list(Ys[k])
            x = to_t(xs); y = torch.from_numpy(np.array(ys, np.float32))
            if rng.random() < 0.5: x = x.flip(3)
            loss = loss_f(net(x), y); opt.zero_grad(); loss.backward(); opt.step()
    net.eval(); return net

def predict(net, X):
    with torch.no_grad():
        x = to_t(list(X)); return ((net(x).exp() + net(x.flip(3)).exp()) / 2).numpy()

if __name__ == "__main__":
    torch.set_num_threads(2)
    init = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1] != "none" else None
    use_sim = init is not None
    out = sys.argv[2] if len(sys.argv) > 2 else None
    L = json.load(open(f"{ROOT}/labels.json")); idx = json.load(open(f"{ROOT}/index.json"))
    keys = sorted(L); X = np.stack([cv2.imread(f"{ROOT}/img/{k}.png") for k in keys]); Y = np.array([L[k] for k in keys], np.float32)
    ms = np.array([idx[k]["match"] for k in keys]); um = sorted(set(ms)); rng = np.random.default_rng(3); rng.shuffle(um)
    fold = {m: i % 5 for i, m in enumerate(um)}; F = np.array([fold[m] for m in ms])
    Xs, Ys = make(6000, 9) if use_sim else (None, None)
    P = np.zeros_like(Y)
    for f in range(5):
        tr, te = F != f, F == f
        net = fit(init, X[tr], Y[tr], Xs, Ys, seed=f)
        P[te] = predict(net, X[te])
    corr = [round(float(np.corrcoef(P[:, j], Y[:, j])[0, 1]), 2) for j in range(3)]
    print(f"init={init} held-out vs hand labels: corr r/b/y {corr}  MAE {np.abs(P - Y).mean(0).round(2)}", flush=True)
    if out:
        net = fit(init, X, Y, Xs, Ys, seed=11); torch.save(net.state_dict(), out); print("saved", out)
