"""Called by pending.py every 5 minutes: keeps three stack-reading workers running while stack_jobs.json has matches
left, and says whether there's work (so the Mac stays awake). Delete stack_jobs.json or add a STOP file to stop."""
import os, sys, json, subprocess
H = os.path.dirname(os.path.abspath(__file__))
def alive(pidfile):
    try:
        pid = int(open(pidfile).read().strip()); os.kill(pid, 0); return True
    except Exception:
        return False
def work_left():
    p = os.path.join(H, "stack_jobs.json")
    if not os.path.exists(p) or os.path.exists(os.path.join(H, "STOP")):
        return False
    done = set(f[:-9] for f in os.listdir(os.path.join(H, "out")) if f.endswith(".end.json")) if os.path.isdir(os.path.join(H, "out")) else set()
    for f in os.listdir(H):                     # matches whose download failed in 3 runs count as done
        if f.startswith("fails_") and f.endswith(".json"):
            try:
                done |= {k for k, v in json.load(open(os.path.join(H, f))).items() if v >= 3}
            except Exception:
                pass
    return any(j["id"] not in done for j in json.load(open(p)))
def ensure(n=3):
    if not work_left():
        return False
    for k in range(n):
        pf = os.path.join(H, f"worker{k}.pid")
        if alive(pf):
            continue
        lf = open(os.path.join(H, "log.txt"), "a")
        p = subprocess.Popen(["caffeinate", "-i", sys.executable, os.path.join(H, "mac_stacks.py"), str(k), str(n)],
                             cwd=H, stdout=lf, stderr=subprocess.STDOUT, start_new_session=True)
        open(pf, "w").write(str(p.pid))
    return True
if __name__ == "__main__":
    sys.exit(0 if ensure() else 1)
