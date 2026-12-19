"""Stack reading for Signature matches, run on the Mac by the always-on queue service.

For each match in stack_jobs.json: download just that match from its YouTube stream, read every Goal's stack every
2 seconds (tools/stackreader/timeline.py) and the field at the buzzer (tools/end_state.py), save both, delete the clip.
Worker K of N takes the matches whose name hashes to K. Results: stackjob/out/<id>.tl.json and <id>.end.json.
Usage: python mac_stacks.py K N
"""
import json, os, sys, time, zlib, subprocess, shutil, traceback
H = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [H, os.path.join(H, "tools")]
K, N = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (0, 1)
OUT = os.path.join(H, "out"); TMP = os.path.join(H, "tmp", str(K)); os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)
STOP = os.path.join(H, "STOP")

def log(*a):
    print(time.strftime("%m-%d %H:%M:%S"), f"[{K}]", *a, flush=True)

try:
    import yt_dlp  # noqa
except ImportError:
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "yt-dlp"], check=False)
    import yt_dlp

import imageio_ffmpeg
FF = imageio_ffmpeg.get_ffmpeg_exe()
bindir = os.path.join(H, "bin"); os.makedirs(bindir, exist_ok=True)
for name in ("ffmpeg",):
    p = os.path.join(bindir, name)
    if not os.path.exists(p):
        try: os.symlink(FF, p)
        except FileExistsError: pass
os.environ["PATH"] = bindir + os.pathsep + os.environ.get("PATH", "")
# ffprobe isn't needed: the readers only call ffmpeg

import torch
torch.set_num_threads(2)
import end_state as E
from stackreader import timeline as TL
from stackreader.apply import load
from vexvision.detect import Detector

dev = "mps" if torch.backends.mps.is_available() else None
E._DET = Detector(os.path.join(H, "models", "goals.pt"), imgsz=960, conf=0.15, device=dev)
NETS = load(",".join(os.path.join(H, "models", m) for m in ("stackreader.pt", "stackreader_v2.pt")))
# tuned on Signature broadcasts: one for the usual strip, one for a taller strip (tall stacks run off the usual one)
SIG = None
if all(os.path.exists(os.path.join(H, "models", m)) for m in ("stackreader_sig.pt", "stackreader_sigtall.pt")):
    SIG = (load(os.path.join(H, "models", "stackreader_sig.pt")), load(os.path.join(H, "models", "stackreader_sigtall.pt")))
E.RAW = TMP; E.CLIPS = [TMP]
TL.OUT = OUT

URLS = {}
def stream_url(vid):
    u, t = URLS.get(vid, (None, 0))
    if u and time.time() - t < 3 * 3600:
        return u
    opts = {"quiet": True, "no_warnings": True, "format": "bv*[height<=720][vcodec^=avc1][protocol^=http]/bv*[height<=720]"}
    with yt_dlp.YoutubeDL(opts) as y:
        info = y.extract_info(f"https://www.youtube.com/watch?v={vid}", download=False)
    u = info.get("url") or info["requested_formats"][0]["url"]
    URLS[vid] = (u, time.time()); return u

GAP = 25                                      # seconds between matches per worker
FAILS = os.path.join(H, f"fails_{K}.json")          # download failures per match; given up on after 3 runs
def fails():
    try: return json.load(open(FAILS))
    except Exception: return {}
def fetch(job, dst):
    for attempt in range(3):
        bot = False
        try:
            u = stream_url(job["yt"])
            r = subprocess.run([FF, "-nostdin", "-v", "error", "-y", "-ss", str(job["start"]), "-t", str(job["len"]), "-i", u,
                                "-c", "copy", "-an", "-f", "mp4", dst + ".part"], timeout=600)
            if r.returncode == 0 and os.path.getsize(dst + ".part") > 1e6:
                os.replace(dst + ".part", dst); return True
        except Exception as e:
            log(job["id"], "download try", attempt + 1, "failed:", e); bot = "not a bot" in str(e)
        # YouTube's "not a bot" check means we're asking too often: back off for minutes, not seconds
        URLS.pop(job["yt"], None); time.sleep(150 * (attempt + 1) if bot else 10)
    return False

jobs = json.load(open(os.path.join(H, "stack_jobs.json")))
mine = [j for j in jobs if zlib.crc32(j["id"].encode()) % N == K]
log(f"{len(mine)} matches for this worker on {dev or 'cpu'}, Signature models {'on' if SIG else 'off'}")
for j in mine:
    if os.path.exists(STOP):
        log("STOP file found, stopping"); break
    mid = j["id"]; tl = os.path.join(OUT, mid + ".json"); en = os.path.join(OUT, mid + ".end.json")
    if os.path.exists(en):
        continue
    time.sleep(GAP)                              # space out requests to YouTube
    t0 = time.time(); clip = os.path.join(TMP, mid + ".mp4")
    try:
        if not fetch(j, clip):
            F = fails(); F[mid] = F.get(mid, 0) + 1; json.dump(F, open(FAILS, "w"))
            total = 0
            for f in os.listdir(H):
                if f.startswith("fails_") and f.endswith(".json"):
                    try: total += json.load(open(os.path.join(H, f))).get(mid, 0)
                    except Exception: pass
            if total >= 3:
                json.dump({"error": "download failed"}, open(en, "w"))
            continue
        raw = {k: j[k] for k in ("t_start", "t_driver", "cal_log", "box_log", "final_state")}
        json.dump(raw, open(os.path.join(TMP, mid + ".json"), "w"))
        if not os.path.exists(tl):
            TL.run(mid, NETS, sig=SIG)
        r = E.read_match(mid)
        json.dump(r or {"error": "no reading"}, open(en + ".tmp", "w")); os.replace(en + ".tmp", en)
        log(mid, f"{time.time() - t0:.0f}s")
    except Exception as e:
        log(mid, "failed:", e); traceback.print_exc()
        json.dump({"error": str(e)}, open(en, "w"))
    finally:
        for f in (clip, clip + ".part", os.path.join(TMP, mid + ".json")):
            try: os.remove(f)
            except OSError: pass
log("worker done")
