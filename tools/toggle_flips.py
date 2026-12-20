"""Find the moments a robot actually flips a Toggle, and add them to each replay.

A flip is counted only when all three hold:
  - the Toggle on that wall is seen changing colour during the match (changes less than 4 s apart
    are one flip, ending on the last colour),
  - a robot is touching it: its centre within half a metre of the Toggle from 2 s before the change
    to half a second after (the closest one gets the credit),
  - it ends fully on one colour as seen from the field (a half-turned, two-colour Toggle counts for
    no one; flips checked on the video that ended like that are in data/toggle_split.json),
  - the new colour stays: once robots have moved away (over 0.7 m), at least 80% of the next 15 s
    of readings show it, or, with nobody clear of it, it is read at least twice more.

Robots merely parked near a Toggle (defending it, or scoring on a Goal beside it) never count.
Only the Toggles the camera can see are read, so counts are a floor, not a total.
Checked by eye against match video: 20 of 20 on the Speedway stream, 19 of 20 on single-match uploads.

    python -m tools.toggle_flips RAW REPLAYS_DIR OUT_JSON
"""
import glob, json, os, sys
import numpy as np
from vexvision import events as E, field as F

TOUCH = 500.0     # mm, robot centre to the Toggle
CLEAR = 700.0     # mm, everyone further than this counts as "moved away"
GROUP = 4.0       # s, colour changes closer than this are one flip
HOLD = 0.8


def _pos(path, t):
    if not path or t < path[0][0] - 1 or t > path[-1][0] + 1:
        return None
    p = np.asarray(path, float)
    return np.interp(t, p[:, 0], p[:, 1]) * 1000, np.interp(t, p[:, 0], p[:, 2]) * 1000


def obs_of(perc, topdown=None, v3=None):
    """Toggle readings: the stream reader's, or for top-down local streams the wall-bar reader's
    (tools/strategy/toggle2.py, saved in data/strategy/toggles_topdown/), or the bar finder's re-read of the video
    (tools/toggle_reread.py, saved in data/strategy/toggles_v3/), whichever saw that wall most."""
    obs = {q: [(t, c) for t, c in v] for q, v in (perc.get("toggle_obs") or {}).items()}
    for q, v in (topdown or {}).items():
        mine = [(t, c) for t, c, s, n in v if c]
        if len(mine) > sum(1 for _, c in obs.get(q, []) if c):
            obs[q] = mine
    for q in v3_walls(v3):
        obs[q] = [(t, c) for t, c in v3["obs"][q]]
    return obs


def v3_walls(v3):
    """walls the bar finder read in at least a quarter of its frames: its readings are used there (checked by eye,
    see tools/toggle_reread.py), ahead of the older readers"""
    return {q for q, v in ((v3 or {}).get("obs") or {}).items() if v and sum(1 for _, c in v if c) >= 0.25 * len(v)}


def unblocked(perc, obs, robots, clear=CLEAR):
    """Drop readings taken while a robot was within `clear` of that Toggle: robots carry red and blue parts,
    and at the start of a match they sit right next to their own Toggles."""
    ts = perc.get("t_start")
    if ts is None:
        return obs
    out = {}
    for q, v in obs.items():
        tx, ty = F.TOGGLES[q]
        keep = []
        for t, c in v:
            if c:
                d = [np.hypot(p[0] - tx, p[1] - ty) for r in robots for p in [_pos(r["path"], t - ts)] if p is not None]
                if d and min(d) < clear:
                    c = None
            keep.append((t, c))
        out[q] = keep
    return out


def auton_end(perc, obs):
    """Colour each Toggle shows at the end of autonomous (None if not seen)."""
    ts = perc.get("t_start")
    out = {}
    for q, v in obs.items():
        ser = E.stable_series([(t, c) for t, c in v if c and ts <= t <= ts + 15], 0.75)
        out[q] = ser[-1][1] if ser else None
    return out


def flips(perc, robots, split_end=frozenset(), driver=15.0, bad=frozenset(), obs=None):
    """robots: replay robots (team, alliance, path in metres, t after the match starts).
    driver: seconds from the start of autonomous to the start of driver control (streams often pause
    between the two), so the match ends at driver + 105. bad: walls whose colour this stream reads wrong."""
    ts = perc.get("t_start")
    if ts is None:
        return []
    out = []
    for q, obs_q in (obs if obs is not None else perc.get("toggle_obs") or {}).items():
        if q in bad:
            continue
        tx, ty = F.TOGGLES[q]
        ins = [(t, c) for t, c in obs_q if c and ts <= t <= ts + driver + 107]
        ser = E.stable_series(ins, 0.75)
        ch = [(t1, c0, c1) for (_, c0), (t1, c1) in zip(ser, ser[1:])]
        groups = []
        for c in ch:
            if groups and c[0] - groups[-1][-1][0] <= GROUP:
                groups[-1].append(c)
            else:
                groups.append([c])

        def dists(t):
            res = []
            for i, r in enumerate(robots):
                p = _pos(r["path"], t - ts)
                if p is not None:
                    res.append((float(np.hypot(p[0] - tx, p[1] - ty)), i))
            return res

        for g in groups:
            t1, c_from, c_to = g[0][0], g[0][1], g[-1][2]
            if c_from == c_to:
                continue
            # ending half turned ("split", or found so on the video) is not a flip; it is kept as a
            # "half" so a robot that keeps leaving Toggles half turned can be spotted
            half = c_to == "split" or (q, round(t1 - ts, 2)) in split_end
            if not half and c_to not in ("red", "blue", "yellow"):
                continue
            near = [d for tt in np.arange(t1 - 2, g[-1][0] + 0.6, 1 / 3) for d in dists(tt)]
            if not near or min(near)[0] > TOUCH:
                continue
            wi = min(near)[1]; who = robots[wi]
            after = [(t, c) for t, c in ins if g[-1][0] < t <= g[-1][0] + 15]
            clear = [c for t, c in after if min([d for d, _ in dists(t)] or [9e9]) > CLEAR]
            if clear:
                if sum(c == c_to for c in clear) / len(clear) < HOLD:
                    continue
            elif sum(c == c_to for _, c in after) < 2:
                continue
            nxt = [t for t, c in ser if t > g[-1][0] and c != c_to]
            until = round(nxt[0] - ts, 2) if nxt else None
            out.append({"t": round(t1 - ts, 2), "until": until, "type": "half" if half else "flip", "q": q, "robot": wi, "team": who.get("team"), "alliance": who["alliance"], "to": c_to,
                        "theirs": F.QUADRANT_COLOR[q] != who["alliance"]})
    return sorted(out, key=lambda e: e["t"])


def settle_times(ser, q, seen_rel, fl, robots):
    """A Toggle's new colour is only read once robots have moved away from it, so a change shows up late. Checked
    against the video (Dec 19), about a quarter of changes were already visible 3 s before their recorded time. Move
    each change back to when it most likely happened: a flip seen at that Toggle in the unread stretch, otherwise
    the first moment in that stretch a robot was touching the Toggle."""
    tx, ty = F.TOGGLES[q]; out = [list(ser[0])]
    for t, c in ser[1:]:
        before = [x for x in seen_rel if x < t - 0.05]
        t0 = before[-1] if before else None
        nt = t
        if t0 is not None and t - t0 > 1.5:
            f = [e["t"] for e in fl if e.get("type") == "flip" and e.get("q") == q and e.get("to") == c and t0 - 0.5 <= e["t"] <= t]
            if f:
                nt = min(f)
            else:
                for a in np.arange(t0, t, 0.5):
                    if any((p := _pos(r["path"], a)) is not None and np.hypot(p[0] - tx, p[1] - ty) < TOUCH for r in robots):
                        nt = a; break
        out.append([round(float(max(nt, out[-1][0] + 0.1)), 1), c])
    return out


def series(perc, obs, driver, bad, fl=(), robots=()):
    """Who each Toggle showed through the match, for the replay's Toggle strip: {wall: [[t, colour], ...]}
    (t as in the replay, colour red/blue/yellow/split). Only walls read often enough, and not misread."""
    ts = perc.get("t_start")
    if ts is None:
        return {}
    out = {}
    for q, v in obs.items():
        if q in bad:
            continue
        span = [(t, c) for t, c in v if ts - 1 <= t <= ts + driver + 106]
        seen = [(t, c) for t, c in span if c]
        if len(span) < 20 or len(seen) < 0.4 * len(span):
            continue
        ser = E.stable_series(seen, 1.5)
        if ser:
            ser = [[round(t - ts, 1), c] for t, c in ser]
            out[q] = settle_times(ser, q, [t - ts for t, c in span if c], fl, robots) if robots else ser
    return out


SPLIT = {}   # flips checked on the video that ended half turned (data/toggle_split.json)

def auton_reads(perc, obs):
    """Every red/blue reading during autonomous, per wall: (readings, readings showing the other alliance)."""
    ts = perc.get("t_start"); out = {}
    for q, v in obs.items():
        cs = [c for t, c in v if c in ("red", "blue") and ts <= t <= ts + 15]
        out[q] = (len(cs), sum(c != F.QUADRANT_COLOR[q] for c in cs))
    return out


def bad_walls(items, reads=()):
    """Walls a stream reads wrong. In autonomous neither alliance may touch the other's side, so a Toggle
    showing the other alliance's colour at the end of autonomous is almost always a misread (the camera sees
    the back of the Toggle). A wall where over a quarter of autonomous endings look like that is skipped."""
    import collections
    c = collections.defaultdict(lambda: [0, 0])
    for ev, ae in items:
        for q, col in ae.items():
            if col in ("red", "blue"):
                c[(ev, q)][0] += 1
                c[(ev, q)][1] += col != F.QUADRANT_COLOR[q]
    bad = {k for k, (n, o) in c.items() if (n >= 8 and o / n > 0.25) or (n >= 4 and o / n > 0.5)}
    r = collections.defaultdict(lambda: [0, 0])
    for ev, rd in reads:
        for q, (n, o) in rd.items():
            r[(ev, q)][0] += n; r[(ev, q)][1] += o
    bad |= {k for k, (n, o) in r.items() if (n >= 6 and o / n > 0.5) or (n >= 20 and o / n > 0.3)}
    return bad


TOPDOWN = "data/strategy/toggles_topdown"
V3 = "data/strategy/toggles_v3"
def _v3(mid):
    p = os.path.join(V3, mid + ".json")
    return json.load(open(p)) if os.path.exists(p) else None
# walls whose reads were checked frame by frame against the video (Dec 2026). Cornfield's bottom Toggle really does
# show blue after some autonomous runs (a robot pushing it lands it on the wrong face), so the rule above would drop it.
CHECKED = {("Illini Cornfield Clash Jr. (Fall 2026)", q) for q in "ESW"}


def main(raw, rdir, out_path):
    sp = os.path.join(os.path.dirname(out_path), "toggle_split.json")
    SPLIT.update(json.load(open(sp)) if os.path.exists(sp) else {})
    allf, n = {}, 0
    files, ae, rd = [], [], []
    for f in sorted(glob.glob(os.path.join(rdir, "*.json"))):
        mid = os.path.basename(f)[:-5]
        pp = os.path.join(raw, mid + ".perc.json")
        if mid == "index" or not os.path.exists(pp) or os.path.getsize(pp) == 0:
            continue
        R = json.load(open(f))
        if not isinstance(R, dict) or "robots" not in R:
            continue
        td = os.path.join(TOPDOWN, mid + ".json")
        P = json.load(open(pp))
        if P.get("t_start") is not None:
            # the "read wrong" test is for the old readers (the bar finder's walls skip it, see below)
            Ou = unblocked(P, obs_of(P, json.load(open(td)) if os.path.exists(td) else None), R["robots"])
            ae.append((R.get("event"), auton_end(P, Ou))); rd.append((R.get("event"), auton_reads(P, Ou)))
        files.append((f, mid, pp, td))
    BAD = bad_walls(ae, rd) - CHECKED

    print("walls read wrong, skipped:", sorted(BAD))
    for f, mid, pp, td in files:
        R = json.load(open(f)); P = json.load(open(pp))
        O = obs_of(P, json.load(open(td)) if os.path.exists(td) else None, _v3(mid))
        V = _v3(mid)
        # Walls the bar finder re-read skip the "read wrong" test: it was checked by eye (94 of 94 readings right on
        # five matches, two camera set-ups), and on some fields a Toggle isn't reset between matches, so it really
        # does start in the other alliance's colour, which the test would take for a misread.
        mine = v3_walls(V)
        bad = {q for (ev, q) in BAD if ev == R.get("event") and q not in mine}
        fl = flips(P, R["robots"], {(x["q"], x["t"]) for x in SPLIT.get(mid, [])}, driver=R.get("driver") or 15.0, bad=bad, obs=O)
        before_t, before_f = R.get("toggles") or {}, [e for e in R["events"] if e.get("type") in ("flip", "half")]
        # the old colour-change events were unreliable and unused; flips replace them
        R["events"] = [e for e in R["events"] if e.get("type") not in ("toggle", "flip", "half")] + fl
        R["events"].sort(key=lambda e: e["t"])
        U = unblocked(P, O, R["robots"])
        if mine:   # the bar finder needs a long thin bar right at the Toggle, so only a robot on top of it hides it
            U.update({q: v for q, v in unblocked(P, {q: O[q] for q in mine}, R["robots"], clear=350.0).items()})
        R["toggles"] = series(P, U, R.get("driver") or 15.0, bad, fl, R["robots"])
        # Some perception files were rebuilt after a workspace reset and hold less than the originals the replays were
        # made from. A wall the replay already had and this run can't read keeps its colours and flips.
        for q in [q for q, v in before_t.items() if v and q not in R["toggles"]]:
            R["toggles"][q] = before_t[q]
            keep = [e for e in before_f if e.get("q") == q and not any(x.get("q") == q for x in fl)]
            R["events"] += keep; fl = fl + keep
        R["events"].sort(key=lambda e: e["t"])
        json.dump(R, open(f, "w"), separators=(",", ":"))
        allf[mid] = fl; n += sum(e["type"] == "flip" for e in fl)
    json.dump(allf, open(out_path, "w"), indent=0)
    print(f"{n} Toggle flips in {sum(1 for v in allf.values() if any(e['type'] == 'flip' for e in v))} of {len(allf)} matches,"
          f" {sum(e['type'] == 'half' for v in allf.values() for e in v)} left half turned")


if __name__ == "__main__":
    main(*sys.argv[1:4])
