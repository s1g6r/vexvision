"""Add what the camera saw at the buzzer to each replay in index.json, so pages can say how a match was decided
without loading the whole replay: the last colour read on each Toggle (and when it last changed), and how many robots
of each alliance were in the Midfield at the end.

A replay's "toggles" series only lists colour changes (toggle_flips writes it that way), so the time of its last entry
is when the Toggle last changed, not when the camera last saw it. Don't read it as "last seen": a Toggle that was
taken with 1:02 left and never changed again shows its last entry at 1:02 left.

    python -m tools.buzzer site2/data/replays
"""
import json, os, sys

MID = 0.6096  # half the Midfield's width, metres (2 ft)
# Yellow Pin halves showing in each Toggle's quadrant at the buzzer (its Alliance Goal plus the neutral Goal beside it),
# from the stack reader (data/strategy/stacks.json, stacks_sig.json for Signature streams). Each one is worth 10 points
# to whoever holds that Toggle, so a Toggle that changes hands swings 20 points of margin per half. Checked against
# official scores on 144 matches with 2+ quadrants read: margin rises about 0.84 points per point this predicts
# (some halves hide inside Goals and Cups, so it reads a bit low), after season ratings.
QUAD = {"S": ("SW", "SE"), "W": ("WS", "WN"), "N": ("NE", "NW"), "E": ("EN", "ES")}
def load_stacks(base="data/strategy"):
    D = {}
    for f in ("stacks.json", "stacks_sig.json"):
        try:
            D.update(json.load(open(os.path.join(base, f))))
        except FileNotFoundError:
            pass
    return D
half = lambda v: round(v * 2) / 2
def yellow(st):
    y = {w: half(st[g][2]) + (half(st[n][2]) if n in st else 0) for w, (g, n) in QUAD.items() if g in st}
    if "C" in st:
        y["C"] = half(st["C"][2])
    return y


def buzz(R):
    drv = R.get("driver") if R.get("driver") is not None else 15
    end = drv + 105
    tog = {}
    for wall, ser in (R.get("toggles") or {}).items():
        ss = [s for s in ser if s[0] <= end + 1]
        if not ss:
            continue
        last = ss[-1][1]
        k = len(ss) - 1
        while k > 0 and ss[k - 1][1] == last:
            k -= 1
        # seconds left on the match clock when it last changed colour (None if it never changed in driver control)
        took = ss[k][0] if k > 0 and ss[k][0] > drv else None
        left = None if took is None else max(0, round(end - took))
        tog[wall] = [last, left, took]  # took: replay time, for a Watch button
    mid = {"red": 0, "blue": 0}
    for r in R.get("robots") or []:
        pts = [p for p in r.get("path") or [] if p[0] <= end]
        # only count a robot we still had in the last 10 seconds
        if pts and pts[-1][0] >= end - 10 and abs(pts[-1][1]) + abs(pts[-1][2]) <= MID and r.get("alliance") in mid:
            mid[r["alliance"]] += 1
    out = {"t": tog}
    if any((r.get("path") or [[0]])[-1][0] >= end - 10 for r in R.get("robots") or []):
        out["m"] = [mid["red"], mid["blue"]]
    return out


def main(rep):
    p = os.path.join(rep, "index.json")
    idx = json.load(open(p))
    ST = load_stacks()
    n = 0
    for x in idx:
        f = os.path.join(rep, x["id"] + ".json")
        if not os.path.exists(f) or not x.get("replay", True):
            x.pop("bz", None)
            continue
        try:
            x["bz"] = buzz(json.load(open(f)))
            if x["id"] in ST and yellow(ST[x["id"]]):
                x["bz"]["y"] = yellow(ST[x["id"]])
            n += 1
        except Exception as e:  # a broken replay file shouldn't stop the rest
            print("skip", x["id"], e)
    json.dump(idx, open(p, "w"), indent=0)
    print(f"{n} of {len(idx)} matches got a buzzer summary")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "site2/data/replays")
