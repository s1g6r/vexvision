"""Train the stack reader on rendered strips: a small CNN that predicts how many red, blue and yellow Pin halves
score on the stack (Poisson counts). CPU-sized on purpose."""
import sys, os, json, time, numpy as np, torch, torch.nn as nn
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from stackreader import sim

class Net(nn.Module):
    def __init__(s):
        super().__init__()
        def blk(i, o): return nn.Sequential(nn.Conv2d(i, o, 3, padding=1), nn.BatchNorm2d(o), nn.ReLU(), nn.Conv2d(o, o, 3, padding=1), nn.BatchNorm2d(o), nn.ReLU(), nn.MaxPool2d(2))
        s.f = nn.Sequential(blk(3, 24), blk(24, 48), blk(48, 72), blk(72, 96))           # 128x64 -> 8x4
        s.h = nn.Sequential(nn.Flatten(), nn.Dropout(0.2), nn.Linear(96 * 8 * 4, 128), nn.ReLU(), nn.Linear(128, 3))
    def forward(s, x):
        return s.h(s.f(x))                                   # log rate of r, b, y halves

def to_t(imgs):
    x = torch.from_numpy(np.ascontiguousarray(np.stack(imgs)[..., ::-1])).float().permute(0, 3, 1, 2) / 255.0
    return (x - 0.45) / 0.25

def make(n, seed):
    rng = np.random.default_rng(seed); X, Y = [], []
    for _ in range(n):
        im, v, _ = sim.render(rng); X.append(im); Y.append([v["r"], v["b"], v["y"]])
    return np.stack(X), np.array(Y, np.float32)

if __name__ == "__main__":
    torch.set_num_threads(2)
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 30000; ep = int(sys.argv[2]) if len(sys.argv) > 2 else 8
    out = sys.argv[3] if len(sys.argv) > 3 else "models/stackreader.pt"
    t0 = time.time(); X, Y = make(n, 1); Xv, Yv = make(1500, 2); print("rendered", n, round(time.time() - t0), "s", flush=True)
    net = Net(); opt = torch.optim.AdamW(net.parameters(), 2e-3, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, 3e-3, total_steps=ep * (n // 128))
    loss_f = nn.PoissonNLLLoss(log_input=True)
    xv = to_t(list(Xv)); yv = torch.from_numpy(Yv)
    for e in range(ep):
        net.train(); perm = np.random.permutation(n); tl = 0
        for i in range(0, n - 127, 128):
            b = perm[i:i + 128]; x = to_t(list(X[b])); y = torch.from_numpy(Y[b])
            if np.random.rand() < 0.5: x = x.flip(3)
            loss = loss_f(net(x), y); opt.zero_grad(); loss.backward(); opt.step(); sched.step(); tl += loss.item()
        net.eval()
        with torch.no_grad():
            p = torch.cat([net(xv[i:i + 256]).exp() for i in range(0, len(xv), 256)])
        mae = (p - yv).abs().mean(0).numpy()
        print(f"epoch {e} loss {tl / (n // 128):.3f} val MAE r/b/y {mae.round(2)} {round(time.time() - t0)}s", flush=True)
        torch.save(net.state_dict(), out)
