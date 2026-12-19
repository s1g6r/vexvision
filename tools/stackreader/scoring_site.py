"""site2/data/scoring.json for the replay's scoring rows: {match: [[clock s, team, side, goal, colour, halves], ...]}.
From data/strategy/credit.json events; clock is match time (autonomous 0-15, then 15 + driver time).
Teams are only named where the robot's name is sure; otherwise the entry carries an empty name."""
import json, os
RAW = "/home/claude/work/raw"
CR = json.load(open("data/strategy/credit.json"))
out = {}
for mid, cr in CR.items():
    P = json.load(open(f"{RAW}/{mid}.json"))
    side, sure = {}, {}
    for r in P["robots"]:
        k = r["team"] or f"#{r['track']}"
        side[k] = r["alliance"]
        sure[k] = bool(r["team"]) and (r.get("confidence") or 0) >= 0.75 and r.get("seen_share", 0) >= 0.55
    ev = []
    for who, o in cr.items():
        if who == "_none":
            continue
        # rises on the same Goal and colour less than 5 s apart are one placement spread over a few readings
        runs = {}
        for c, g, col, h in sorted(o.get("events", [])):
            k = (g, col); r = runs.setdefault(k, [])
            if r and c - r[-1][2] <= 5:
                r[-1][1] += h; r[-1][2] = c
            else:
                r.append([c, h, c])
        for (g, col), r in runs.items():
            for c, h, _ in r:
                if h >= 0.15:
                    ev.append([round(c, 1), who if sure.get(who) else "", side.get(who, ""), g, col, round(h, 1)])
    ev.sort()
    if ev:
        out[mid] = ev
json.dump(out, open("site2/data/scoring.json", "w"), separators=(",", ":"))
print(len(out), "matches,", sum(map(len, out.values())), "scoring events,", os.path.getsize("site2/data/scoring.json") // 1024, "KB")
