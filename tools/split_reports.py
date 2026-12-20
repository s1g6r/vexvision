"""Split site2/data/reports.json for the website.

reports.json stays the full file the tools read and write. The site loads two smaller things instead:
- site2/data/reports_lite.json: every team's report without its per-match detail (about a quarter of the size),
  plus "mm", one short row per tracked match for the league-wide "Robots like yours" comparison:
  [match id, alliance, role, trips to their Toggles, a trip in the last 25 s (1/0), where it ended]
- site2/data/rm/<TEAM>.json: that team's per-match detail (routes, raids, roles...), fetched only for the teams a page shows
- site2/data/ts/<TEAM>.json: that team's entry in team_stats.json (only team pages read it)

Run after anything that rewrites reports.json or team_stats.json (tools/finalize.py does it, last).
Usage: python -m tools.split_reports [site2/data]
"""
import json
import os
import sys


def main(data="site2/data"):
    src = os.path.join(data, "reports.json")
    R = json.load(open(src))
    out_dir = os.path.join(data, "rm")
    os.makedirs(out_dir, exist_ok=True)
    lite = {}
    for team, rep in R.items():
        ms = rep.get("matches") or []
        lite[team] = {k: v for k, v in rep.items() if k != "matches"}
        lite[team]["n"] = rep.get("n", len(ms))
        lite[team]["mm"] = [[m.get("id"), m.get("alliance"), m.get("role"), len(m.get("raids") or []),
                             1 if any(r[0] >= 95 for r in (m.get("raids") or [])) else 0, m.get("end_at")] for m in ms]
        with open(os.path.join(out_dir, team + ".json"), "w") as f:
            json.dump(ms, f, separators=(",", ":"), ensure_ascii=False)
    # files for teams that no longer have a report
    keep = {t + ".json" for t in R}
    for fn in os.listdir(out_dir):
        if fn.endswith(".json") and fn not in keep:
            os.remove(os.path.join(out_dir, fn))
    with open(os.path.join(data, "reports_lite.json"), "w") as f:
        json.dump(lite, f, separators=(",", ":"), ensure_ascii=False)
    print(f"split {len(R)} reports: reports_lite.json + rm/<team>.json")
    split_dict(os.path.join(data, "team_stats.json"), os.path.join(data, "ts"))


def split_dict(src, out_dir):
    """One file per key: {team: value} -> out_dir/<team>.json, removing files for teams no longer in it."""
    if not os.path.exists(src):
        return
    D = json.load(open(src))
    os.makedirs(out_dir, exist_ok=True)
    for team, v in D.items():
        with open(os.path.join(out_dir, team + ".json"), "w") as f:
            json.dump(v, f, separators=(",", ":"), ensure_ascii=False)
    keep = {t + ".json" for t in D}
    for fn in os.listdir(out_dir):
        if fn.endswith(".json") and fn not in keep:
            os.remove(os.path.join(out_dir, fn))
    print(f"split {len(D)} entries of {os.path.basename(src)} into {os.path.basename(out_dir)}/<team>.json")


if __name__ == "__main__":
    main(*sys.argv[1:])
