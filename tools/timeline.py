"""Per-match timelines for strategy work: where every robot is each half second, what colour each Toggle shows,
which flips we saw, and the live score where the stream shows one.

All positions are in field mm, turned so each robot's own side is where red's is (own Alliance Goals bottom-left,
own Toggles S and W). Times are on the match clock: 0-15 autonomous, 15-120 driver control, whatever pause the
stream had between the two (often 15-45 s while the referees score autonomous) taken out.

Writes /home/claude/work/strat/timelines.pkl: {match id: {...}}.
Usage: python -m tools.timeline
"""
import glob, json, os, pickle, re
import numpy as np
from vexvision import events as E, field as F
from tools import scout_report as SR

RAW = "/home/claude/work/raw"
OUT = "/home/claude/work/strat"
T = np.arange(0, 120.01, 0.5)
OPP_Q = {"red": {"S": "own", "W": "own", "N": "far", "E": "far"}, "blue": {"N": "own", "E": "own", "S": "far", "W": "far"}}
# own-frame names of Toggles: own quadrants become S/W, far ones N/E
TURN_Q = {"red": {"S": "S", "W": "W", "N": "N", "E": "E"}, "blue": {"N": "S", "E": "W", "S": "N", "W": "E"}}


def vid(m, td):
    """Match clock -> seconds after autonomous started in the video."""
    m = np.asarray(m, float)
    return np.where(m <= 15, m, td + (m - 15))


def clk(t, td):
    """Seconds after autonomous started in the video -> match clock (a time in the pause counts as 15)."""
    return t if t <= 15 else (15.0 if t < td else 15 + (t - td))


def label_of(match):
    m = re.match(r"Qual (\d+)", match or "")
    if m:
        return "Q " + m.group(1)
    m = re.match(r"(QF|SF|R16|Final|F)\s*(\d+)-(\d+)", match or "")
    return None


def main():
    os.makedirs(OUT, exist_ok=True)
    off = json.load(open("site2/data/official.json"))
    rate = {t: (v.get("season") or {}).get("rating") for t, v in off["teams"].items()}
    idx = [x for x in json.load(open("site2/data/replays/index.json")) if not x.get("error") and (x.get("calibrated") or 0) >= 0.6]
    flips = json.load(open("data/toggle_flips.json"))
    out = {}
    for meta in idx:
        i = meta["id"]
        o = off["matches"].get(i)
        if not o or o.get("rs") is None:
            continue
        p = os.path.join(RAW, i + ".json")
        pp = os.path.join(RAW, i + ".perc.json")
        if not os.path.exists(p):
            continue
        r = json.load(open(p))
        t0 = r.get("t_start") or 0.0
        td = (r.get("t_driver") or (t0 + 15)) - t0
        robots = []
        for rb in r.get("robots", []):
            path = SR.path_of(r, rb["track"], t0)
            if path is None:
                continue
            tv = vid(T, td)
            x = np.interp(tv, path[:, 0], path[:, 1], left=np.nan, right=np.nan)
            y = np.interp(tv, path[:, 0], path[:, 2], left=np.nan, right=np.nan)
            seen = np.interp(tv, path[:, 0], path[:, 3], left=0, right=0)
            fx, fy = SR.flip(x, y, rb["alliance"])
            robots.append({"team": rb.get("team"), "alliance": rb["alliance"], "conf": rb.get("confidence") or 0,
                           "seen_share": rb.get("seen_share", 0), "x": fx.astype(np.float32), "y": fy.astype(np.float32),
                           "seen": seen.astype(np.float32), "carry": rb.get("carry")})
        tog, live = {}, []
        if os.path.exists(pp):
            d = json.load(open(pp))
            ts = d.get("t_start") or t0
            for q, obs in (d.get("toggle_obs") or {}).items():
                ins = [(clk(t - ts, td), c) for t, c in obs if c and ts - 2 <= t <= ts + td + 107 and not (15 < t - ts < td)]
                vis = len(ins) / max(1, sum(1 for t, _ in obs if ts <= t <= ts + td + 105 and not (15 < t - ts < td)))
                tog[q] = {"series": E.stable_series(ins, 0.75), "vis": round(vis, 2), "n": len(ins)}
            lab = label_of(meta.get("match"))
            for t, ov in d.get("overlay_reads", []):
                if lab and ov.get("match") == lab and ov.get("red_score") is not None and ov.get("blue_score") is not None:
                    tt = t - ts
                    if -2 <= tt <= td + 110:
                        live.append((round(clk(tt, td), 1), ov.get("period"), ov.get("clock"), ov["red_score"], ov["blue_score"]))
        rr = [rate.get(t) for t in o["red"] + o["blue"]]
        out[i] = {"event": meta["event"], "event_id": o["event_id"], "match": meta.get("match"), "td": td,
                  "elim": bool(re.match(r"(QF|SF|R16|Final|F )", meta.get("match") or "")),
                  "red": o["red"], "blue": o["blue"], "rs": o["rs"], "bs": o["bs"],
                  "rate": rr, "robots": robots, "toggles": tog, "live": live,
                  "flips": [dict(e, t=round(clk(e["t"], td), 1), until=None if e.get("until") is None else round(clk(e["until"], td), 1)) for e in flips.get(i, [])]}
    pickle.dump(out, open(os.path.join(OUT, "timelines.pkl"), "wb"))
    n_l = sum(1 for v in out.values() if len(v["live"]) >= 10)
    print(len(out), "matches;", n_l, "with a live score series")


if __name__ == "__main__":
    main()
