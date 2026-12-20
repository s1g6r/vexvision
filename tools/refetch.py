"""Download a match clip again exactly as it was first cut (same stream, same start, four pieces), re-read its
Toggles with the bar finder, then delete the clip. Time-boxed so it fits one shell call.
    python -m tools.refetch JOBS OUT_DIR SECONDS [PARALLEL]
JOBS lines: match_id <tab> stream video id <tab> start s <tab> length s <tab> event dir"""
import json, os, subprocess, sys, time, shutil
from concurrent.futures import ThreadPoolExecutor
from tools import toggle_reread as T

FF = os.environ.get("FFMPEG") or shutil.which("ffmpeg") or "ffmpeg"
HOME = os.environ["HOME"]; SCR = os.path.join(HOME, "scratch", "refetch"); os.makedirs(SCR, exist_ok=True)
YTDLP = os.environ.get("YTDLP") or shutil.which("yt-dlp") or os.path.join(HOME, ".local", "bin", "yt-dlp")

def url(v):
    p = os.path.join(SCR, v + ".url")
    if os.path.exists(p) and time.time() - os.path.getmtime(p) < 4 * 3600 and os.path.getsize(p) > 0:
        return open(p).read().strip()
    out = subprocess.run([YTDLP, "-g", "-f", "bv*[height<=720][vcodec^=avc1][protocol^=http]", f"https://www.youtube.com/watch?v={v}"],
                         capture_output=True, text=True, timeout=60).stdout
    u = next((l for l in out.splitlines() if l.startswith("http")), "")
    if u:
        open(p, "w").write(u)
    return u

def fetch(mid, v, s, l):
    u = url(v)
    if not u:
        return None
    q = (l + 3) // 4; parts = []
    def piece(i):
        dst = os.path.join(SCR, f"{mid}.{i}.mp4")
        try:
            r = subprocess.run([FF, "-nostdin", "-v", "error", "-y", "-ss", str(s + i * q), "-t", str(q), "-i", u,
                                "-c", "copy", "-an", "-f", "mp4", dst + ".part"], timeout=240)
        except subprocess.TimeoutExpired:
            return None
        if r.returncode == 0 and os.path.exists(dst + ".part") and os.path.getsize(dst + ".part") > 0:
            os.replace(dst + ".part", dst); return dst
        return None
    with ThreadPoolExecutor(4) as ex:
        parts = list(ex.map(piece, range(4)))
    if not all(parts):
        return None
    lst = os.path.join(SCR, mid + ".txt"); open(lst, "w").write("".join(f"file '{p}'\n" for p in parts))
    clip = os.path.join(SCR, mid + ".mp4")
    r = subprocess.run([FF, "-nostdin", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", clip])
    for p in parts + [lst]:
        try: os.remove(p)
        except OSError: pass
    return clip if r.returncode == 0 else None

def job(line, out):
    mid, v, s, l = line[0], line[1], int(float(line[2])), int(float(line[3]))
    dst = os.path.join(out, mid + ".json")
    clip = fetch(mid, v, s, l)
    if not clip:
        return mid, "fetch failed"
    try:
        r = T.reread(mid, clip)
        if r:
            json.dump(r, open(dst, "w"), separators=(",", ":"))
            return mid, {q: sum(1 for _, c in o if c) for q, o in r["obs"].items()}
        return mid, "no calibration"
    finally:
        try: os.remove(clip)
        except OSError: pass

def main(jobs, out, secs, par=6):
    t0 = time.time(); secs = float(secs)
    todo = []
    for l in open(jobs):
        p = l.rstrip("\n").split("\t")
        if len(p) < 4: continue
        pp = os.path.join(T.PERC, p[0] + ".perc.json")
        if os.path.exists(os.path.join(out, p[0] + ".json")) or os.path.exists(os.path.join(out, p[0] + ".fail")): continue
        if not os.path.exists(pp) or os.path.getsize(pp) == 0: continue
        todo.append(p)
    print("left:", len(todo), flush=True)
    with ThreadPoolExecutor(int(par)) as ex:
        futs = []
        for p in todo:
            if time.time() - t0 > secs: break
            while sum(not f.done() for f in futs) >= int(par):
                time.sleep(0.5)
                if time.time() - t0 > secs: break
            if time.time() - t0 > secs: break
            futs.append(ex.submit(job, p, out))
        for f in futs:
            mid, res = f.result()
            if isinstance(res, str):
                open(os.path.join(out, mid + ".fail"), "w").write(res)
            print(mid, res, flush=True)

if __name__ == "__main__":
    main(*sys.argv[1:5])
