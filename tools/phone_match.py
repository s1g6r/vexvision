"""Read a match filmed on a phone (no stream overlay, so no on-screen clock).

Usage: python3 -m tools.phone_match VIDEO --id ipsd-q12 --red 2360A,8995M --blue 8780B,2360D --auton 7.5 --driver 31

--auton / --driver: seconds into the video when autonomous and driver control start. Find them by scrubbing the video:
autonomous is when all four robots first move; driver control is when they move again after the pause. Field sounds
give it away too. Writes the perception log (<id>.perc.json) and the finished reading (<id>.json) to --out
(default /home/claude/work/raw), ready for the usual names / replay / report steps.

Filming that works: one phone, held high (a stand, bleachers, a second-floor railing), landscape, the whole field and all
four Toggles in view, start recording before autonomous and stop after the buzzer, one clip per match."""
import argparse, json, os, subprocess, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from vexvision import analyze as AN
from vexvision.detect import Detector
M = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "models")

def frames(path, fps=3):
    p = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-i", path, "-vf", f"fps={fps},scale=1280:720", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"],
                         stdout=subprocess.PIPE)
    n, k = 1280 * 720 * 3, 0
    while True:
        b = p.stdout.read(n)
        if len(b) < n: break
        yield k / fps, np.frombuffer(b, np.uint8).reshape(720, 1280, 3); k += 1

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video"); ap.add_argument("--id", required=True)
    ap.add_argument("--red", required=True); ap.add_argument("--blue", required=True)
    ap.add_argument("--auton", type=float, required=True); ap.add_argument("--driver", type=float, required=True)
    ap.add_argument("--out", default="/home/claude/work/raw"); ap.add_argument("--device", default=None)
    a = ap.parse_args()
    if not 14 <= a.driver - a.auton <= 60:
        sys.exit("driver should start 15 to 60 s after autonomous (autonomous is 15 s, then a pause)")
    teams = {"red": a.red.split(","), "blue": a.blue.split(",")}
    det = Detector(f"{M}/goals.pt,{M}/robots.pt", device=a.device)
    t0 = time.time()
    res = AN.analyze(frames(a.video), det, teams=teams, log=lambda *x: None, quick=False)
    P = res.pop("perception"); P["times"] = [a.auton, a.driver]
    os.makedirs(a.out, exist_ok=True)
    json.dump(P, open(os.path.join(a.out, a.id + ".perc.json"), "w"), default=float, separators=(",", ":"))
    R = AN.reason(P)
    json.dump(R, open(os.path.join(a.out, a.id + ".json"), "w"), default=float)
    named = [(r["team"], r["alliance"]) for r in R.get("robots", [])]
    print(f"{a.id}: {time.time() - t0:.0f} s, {len(named)} robots tracked, named {named}")

if __name__ == "__main__":
    main()
