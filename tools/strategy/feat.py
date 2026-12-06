"""Robot-match and alliance-match features on the match clock, in each robot's own frame
(own side = x+y<0; own Toggles S=(0,-1780), W=(-1780,0); far Toggles N, E)."""
import numpy as np
from common import *

T = np.arange(0, 120.01, 0.5)
PH = {'auton': (0, 15), 'early': (15, 50), 'mid': (50, 85), 'late': (85, 105), 'end': (105, 120.01)}
SPOTS = {
    'own_tog': [(0, -1780), (-1780, 0)], 'far_tog': [(0, 1780), (1780, 0)],
    'own_goal': [(-600, -1200), (-1200, -600)], 'own_neut': [(600, -1200), (-1200, 600)],
    'far_neut': [(-600, 1200), (1200, -600)], 'opp_goal': [(600, 1200), (1200, 600)], 'center': [(0, 0)],
}
RAD = {'own_tog': 650, 'far_tog': 650, 'center': 450}
def near(x, y, k):
    r = RAD.get(k, 450)
    return np.any([np.hypot(x - a, y - b) < r for a, b in SPOTS[k]], axis=0)

def visits(mask, min_s=1.0, gap_s=2.0):
    """Start times of stays of at least min_s, separated by at least gap_s away."""
    out, i, last_end = [], 0, -99
    n = len(mask)
    while i < n:
        if mask[i]:
            j = i
            while j < n and mask[j]:
                j += 1
            if (T[min(j, n - 1)] - T[i]) >= min_s and T[i] - last_end >= gap_s:
                out.append(T[i])
            last_end = T[min(j, n - 1)]; i = j
        else:
            i += 1
    return out

def robot_feats(r):
    x, y = r['x'].astype(float), r['y'].astype(float)
    ok = ~np.isnan(x)
    if ok.mean() < 0.6:
        return None
    # fill short gaps
    x = np.interp(T, T[ok], x[ok]); y = np.interp(T, T[ok], y[ok])
    far = (x + y) > 0
    mid = (np.abs(x) + np.abs(y)) <= 609.6
    f = {}
    for p, (a, b) in PH.items():
        s = (T >= a) & (T < b)
        f[f'far_{p}'] = far[s].mean(); f[f'mid_{p}'] = mid[s].mean()
        for k in SPOTS:
            f[f'{k}_{p}'] = near(x[s], y[s], k).mean()
    drv = T >= 15
    sp = np.r_[0, np.hypot(np.diff(x), np.diff(y)) / 0.5]
    sp = np.minimum(sp, 3000)
    f['dist_m'] = sp[drv].sum() * 0.5 / 1000
    f['speed_p90'] = np.percentile(sp[drv], 90) / 1000
    # side crossings with hysteresis (300 mm past the line)
    side = 0; cross = []; s_ = (x + y) / np.sqrt(2)
    for t_, v in zip(T, s_):
        if t_ < 15: continue
        if side <= 0 and v > 300: cross.append(t_); side = 1
        elif side >= 0 and v < -300:
            if side == 1: cross.append(t_)
            side = -1
    f['crossings'] = len(cross)
    for k in ('own_tog', 'far_tog', 'center', 'own_goal', 'own_neut', 'far_neut'):
        v = visits(near(x, y, k) & drv)
        f[f'v_{k}'] = len(v); f[f'v_{k}_late'] = sum(t_ >= 100 for t_ in v)
    f['v_far_tog_times'] = visits(near(x, y, 'far_tog') & drv)
    f['end_mid'] = bool(mid[T >= 118].mean() > 0.5)
    f['end_far'] = bool(far[T >= 118].mean() > 0.5)
    f['end_own_tog'] = bool(near(x, y, 'own_tog')[T >= 116].mean() > 0.5)
    f['end_far_tog'] = bool(near(x, y, 'far_tog')[T >= 116].mean() > 0.5)
    f['auton_far'] = bool(far[T < 15].mean() > 0.05)
    f['auton_m'] = sp[T < 15].sum() * 0.5 / 1000
    f['far_drv'] = far[drv].mean()
    # transit: time from leaving own side to arriving near a far Toggle (first arrival after each crossing)
    return f, x, y
