"""Cross-check: the site's last-seconds planner (js/strategy.js) and tools/strategy/planner_sweep.py
must pick the same best plan with the same chance for a few setups.
Run with the site served locally: python3 tests/planner_check.py http://localhost:8090/"""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8090/").rstrip("/") + "/"
import asyncio, importlib.util, json
spec = importlib.util.spec_from_file_location("sw", str(ROOT / "tools/strategy/planner_sweep.py"))
src = open(ROOT / "tools/strategy/planner_sweep.py").read().split("tab=collections")[0]
ns = {"__file__": str(ROOT / "tools/strategy/planner_sweep.py")}; exec(src, ns)
S = json.load(open(str(ROOT / 'site2/data/strategy.json')))
# use "all" rates in python (sweep uses all-level), so ask the page for level all
cases = [(-6,30,2,0,0,('T',3),('T',2),('Y',2),('Y',3)), (-30,15,1,0,1,('T',4),('T',3),('Y',2),('Y',2)), (12,15,2,1,0,('T',2),('T',2),('T',3),('Y',3))]
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=__import__("os").environ.get("CHROME") or None, args=["--use-angle=swiftshader","--enable-unsafe-swiftshader"])
        for m,l,cy,me,th,f,fr,ml,mb in cases:
            score=round(l*70/240)
            s={'margin':m,'left':l,'score':score,'cy':cy,'me':me,'them':th,'q':{'far':f,'far_r':fr,'mine_l':ml,'mine_b':mb}}
            for ans in (False, True):
                w,P = ns['best'](s, ans)
                code=f"{m}_{l}_{score}_{cy}_{me}_{th}_{1 if ans else 0}_all_{f[0]}{f[1]}{fr[0]}{fr[1]}{ml[0]}{ml[1]}{mb[0]}{mb[1]}"
                pg = await b.new_page(); await pg.goto(f"{SITE}?eg={code}#won"); await pg.wait_for_timeout(6000)
                head = await pg.evaluate("document.querySelector('#eg .eg-head')?.textContent")
                top = await pg.evaluate("document.querySelector('#eg .eg-plans li .eg-pw')?.textContent")
                ok = top and abs(int(top.split("%")[0].replace("<1", "0").replace("99", "99")) - round(w * 100)) <= 1
                bad.append(None if ok else code)
                print("ok " if ok else "BAD", code, "| python:", ns['kind'](P), round(w, 3), "| site:", head, top)
                await pg.close()
        await b.close()
bad = []
asyncio.run(main())
bad = [x for x in bad if x]
print("Planner check passed." if not bad else f"Planner check failed: {bad}")
sys.exit(1 if bad else 0)
