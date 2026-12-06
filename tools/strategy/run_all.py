import sys, os, json, glob
sys.path.insert(0, '/home/claude/work/strat/tr'); sys.path.insert(0, '/home/claude/vexvision')
from multiprocessing import Pool
import toggle2 as T2
OUT = '/home/claude/work/strat/tr/out'
os.makedirs(OUT, exist_ok=True)
def job(p):
    i = os.path.basename(p)[:-4]
    o = os.path.join(OUT, i + '.json')
    pp = f'/home/claude/work/raw/{i}.perc.json'
    if os.path.exists(o) or not os.path.exists(pp):
        return
    try:
        json.dump(T2.run_clip(p, pp), open(o, 'w'))
    except Exception as e:
        print(i, e, flush=True)
if __name__ == '__main__':
    clips = sorted(glob.glob('/home/claude/work/cc/clips/*.mp4') + glob.glob('/home/claude/work/gl/clips/*.mp4'))
    with Pool(int(sys.argv[1]) if len(sys.argv) > 1 else 4) as pl:
        for _ in pl.imap_unordered(job, clips):
            pass
    print('done', len(os.listdir(OUT)))
