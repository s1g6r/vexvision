#!/bin/bash
# After staging macjob/export.tgz from the Mac: import the Signature readings and rebuild everything that uses them.
set -e
cd /home/claude/vexvision
mkdir -p /home/claude/work/macout2 && rm -rf /home/claude/work/macout2/out
tar xzf /mnt/user-data/uploads/vexvisionstuff/macjob/export.tgz -C /home/claude/work/macout2
python3 tools/stackreader/import_mac.py /home/claude/work/macout2/out
python3 tools/stackreader/sig_stacks.py
python3 tools/stackreader/check_sig.py 2>/dev/null | tail -3
python3 tools/stackreader/credit.py | tail -1
python3 tools/stackreader/check_credit.py 2>/dev/null | tail -2
python3 tools/stackreader/source_scale.py 2>/dev/null | tail -3
python3 tools/stackreader/scoring_site.py
timeout 590 python3 -m tools.scout_report --raw /home/claude/work/raw --index site2/data/replays/index.json --out site2/data/reports.json | tail -1
