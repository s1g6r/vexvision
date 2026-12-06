# Strategy study scripts (Dec 2026)

Research scripts behind the doc "What wins in Override: strategies, teams and 2360A". They read the cloud workspace's
match files (/home/claude/work/raw) and `tools/timeline.py`'s output, so they are kept for reference, not wired into
the site build.

- `tools/timeline.py` builds per-match timelines on the match clock (the pause between autonomous and driver control is taken out).
- `common.py`: shared loading, team-strength baseline (1.33 points per rating point) and the list of Toggle walls whose colour reads are reliable (checked by colours that are impossible at the end of autonomous).
- `feat.py`, `build_feats.py`: per robot-match features by match phase; `trips.py`: trips across the Autonomous Line.
- `alli.py`, `roles.py`: alliance-level comparisons and the locker / guard / raider / scorer roles.
- `toggle2.py`, `run_all.py`: Toggle colour reader for top-down local streams (Cornfield); reads in data/strategy/toggles_topdown/.
- `localtog.py`, `local_an.py`, `credit.py`, `story.py`: local Toggle timelines, credit for changes, and a text view of one match.
