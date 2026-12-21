"""Checks a built copy of the site before it goes live (run by .github/workflows/pages.yml, also works locally).
Usage: python tests/site_check.py <site url> [live url]
On a phone-sized and a laptop-sized screen it opens the home page, an event prep page, a team page and a report,
and fails if a page throws a script error, scrolls sideways or comes up empty. With a live url it also fails when
the new build has noticeably fewer replays or scouting reports than the live site, unless ALLOW_DROP=1."""
import asyncio, json, os, re, sys, urllib.request
from playwright.async_api import async_playwright

SITE = sys.argv[1].rstrip("/") + "/"
LIVE = sys.argv[2].rstrip("/") + "/" if len(sys.argv) > 2 else None
EV, TEAM = "64351", "2360A"
PAGES = [("home", "", "#prep-out", 2000), ("event prep", f"#event-{EV}-{TEAM}", "#prep-out", 2000),
         ("team page", f"#team-{TEAM}", "#result", 300), ("report", f"#report-{TEAM}", "#result", 300)]
SCREENS = [("phone", {"width": 390, "height": 844}, True), ("laptop", {"width": 1360, "height": 900}, False)]
problems = []


def count(base, path, f):
    with urllib.request.urlopen(base + path, timeout=60) as r:
        return f(json.load(r))


def compare_with_live():
    if not LIVE:
        return
    for what, path, f in [("replays", "data/replays/index.json", len), ("scouting reports", "data/reports_lite.json", len)]:
        try:
            new, old = count(SITE, path, f), count(LIVE, path, f)
        except Exception as e:
            print(f"  couldn't compare {what} with the live site: {e}"); continue
        print(f"  {what}: {new} in this build, {old} live")
        if new < old * 0.98 and os.environ.get("ALLOW_DROP") != "1":
            problems.append(f"{what} dropped from {old} to {new} (put [allow-drop] in the commit message if that's intended)")


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        for screen, vp, mobile in SCREENS:
            ctx = await b.new_context(viewport=vp, is_mobile=mobile, has_touch=mobile, service_workers="block")
            for name, h, sel, need in PAGES:
                pg = await ctx.new_page(); errs = []
                pg.on("pageerror", lambda e: errs.append(str(e)))
                # three.js logs an error when the browser can't give it a WebGL context (this test browser sometimes runs out);
                # the site handles that on purpose (Dec 20, no-WebGL fallback, checked separately below), so only that message is let through
                pg.on("console", lambda m: m.type == "error" and not re.search(r"WebGL context could not be created|Error creating WebGL context", m.text) and errs.append(m.text))
                await pg.goto(SITE + h)
                try:
                    await pg.wait_for_function(f"(document.querySelector('{sel}')?.innerText || '').length > {need}", timeout=30000)
                except Exception:
                    problems.append(f"{screen} {name}: {sel} stayed (nearly) empty")
                try:
                    await pg.wait_for_function("window.__ready === true", timeout=60000)
                except Exception:
                    problems.append(f"{screen} {name}: the page never finished loading")
                await pg.wait_for_timeout(2500)
                st = await pg.evaluate("""({w: innerWidth, sw: document.documentElement.scrollWidth,
                    strip: document.querySelectorAll('#rp-list > button[data-id]').length, find: !!document.querySelector('#rpf-q')})""")
                if st["sw"] > st["w"] + 1:
                    problems.append(f"{screen} {name}: page is {st['sw']} px wide on a {st['w']} px screen")
                # since Dec 19 every screen gets the search-first picker (#rpf-q); the old strip still counts if forced
                if name == "home" and not (st["find"] or st["strip"] > 10):
                    problems.append(f"{screen} home: the replay picker is missing")
                # the Toggle fight features: the game plan tab, a report's section, a match's Toggle plan
                if name == "home":
                    await pg.evaluate("location.hash = 'plan-2360A-2360C-499R-2360H'")
                    try:
                        await pg.wait_for_function("!!document.querySelector('#plan-out .gp') && document.querySelectorAll('#plan-out .gp-card').length >= 3", timeout=20000)
                    except Exception:
                        problems.append(f"{screen} home: the game plan didn't build")
                    # Robots like yours moved to Labs on Dec 20: the plan keeps a pointer to it
                    miss = await pg.evaluate("['.gp-brief', '.calls', '.speed', '.like-ptr', '.calls-check'].filter((c) => !document.querySelector('#plan-out ' + c))")
                    bad = await pg.evaluate(r"(document.getElementById('plan-out').innerText.match(/undefined|NaN|\bhalfs\b|\b1 (matches|halves|times)\b/g) || []).join(', ')")
                    if bad:
                        problems.append(f"{screen} home: the game plan text has {bad}")
                    if miss:
                        problems.append(f"{screen} home: the game plan is missing {', '.join(miss)}")
                    sw = await pg.evaluate("document.documentElement.scrollWidth")
                    if sw > st["w"] + 1:
                        problems.append(f"{screen} home: the game plan makes the page {sw} px wide")
                    # Labs: Robot Lab draws its spec sheet and the Robots-like-yours analysis under it, and the frame reader sits below
                    await pg.evaluate("location.hash = 'labs'")
                    try:
                        await pg.wait_for_function("document.querySelectorAll('#lab-like-out .rl-sheet tbody tr').length >= 5 && /\d/.test(document.querySelector('#track [data-tr=odds] b')?.textContent || '') && !!document.querySelector('#lab-like-out .like-cols') && !!document.querySelector('#read')", timeout=20000)
                    except Exception:
                        problems.append(f"{screen} labs: Robot Lab didn't draw")
                    try:   # the two newer tools: title odds (a row per partner) and the auton clock (a field and a verdict)
                        await pg.wait_for_function("document.querySelectorAll('#lab-br-out .br-tab tbody tr').length >= 2 && !!document.querySelector('#ck-field') && /collision|Close|Clear/.test(document.getElementById('lab-ck-out').innerText)", timeout=20000)
                    except Exception:
                        problems.append(f"{screen} labs: title odds or the auton clock didn't draw")
                    bad = await pg.evaluate(r"(document.getElementById('labs').innerText.match(/undefined|NaN|Infinity/g) || []).join(', ')")
                    if bad:
                        problems.append(f"{screen} labs: the text has {bad}")
                    sw = await pg.evaluate("document.documentElement.scrollWidth")
                    if sw > st["w"] + 1:
                        problems.append(f"{screen} labs: the page is {sw} px wide")
                    # screen-reader labels stay out of sight
                    vis = await pg.evaluate("[...document.querySelectorAll('.vh')].filter((e) => e.getBoundingClientRect().width > 2).length")
                    if vis:
                        problems.append(f"{screen} home: {vis} screen-reader-only labels are showing")
                    # the Broadcast / Rebuilt in 3D switch on Read a frame is whole, not clipped
                    await pg.evaluate("location.hash = 'read'")
                    await pg.wait_for_timeout(800)
                    segh = await pg.evaluate("(() => { const e = document.querySelector('.stagewrap .seg'); return e ? e.getBoundingClientRect().height : -1; })()")
                    if 0 < segh < 30:
                        problems.append(f"{screen} home: the Broadcast / 3D switch is cut off ({segh:.0f} px tall)")
                    # the phone-only "Change event or team" buttons stay hidden on wider screens
                    if st["w"] > 640:
                        shown = await pg.evaluate("[...document.querySelectorAll('.prep-change')].filter((e) => getComputedStyle(e).display !== 'none').length")
                        if shown:
                            problems.append(f"{screen} home: {shown} phone-only change buttons show on a wide screen")
                    # the Teams page before a search lists the teams at the next event
                    await pg.evaluate("location.hash = 'teams'")
                    try:
                        await pg.wait_for_function("document.querySelectorAll('#result .th-row').length >= 4", timeout=10000)
                    except Exception:
                        problems.append(f"{screen} home: the Teams page has no team list before a search")
                    # the alliance selection forecast shows on a finished event with rankings
                    await pg.evaluate("location.hash = 'event-65014-2360S'")
                    try:
                        await pg.wait_for_function("!!document.querySelector('#prep-out .draft')", timeout=15000)
                    except Exception:
                        problems.append(f"{screen} home: the alliance selection forecast is missing on Great Lakes #1")
                want = {"report": ".fight-sec", "event prep": ".tp"}.get(name)
                if want and not await pg.query_selector(want):
                    problems.append(f"{screen} {name}: {want} (Toggle fight) is missing")
                problems.extend(f"{screen} {name}: {e[:200]}" for e in errs)
                print(f"  {screen} {name}: {'ok' if not errs else f'{len(errs)} errors'}")
                await pg.close()
            await ctx.close()
        await b.close()
        # a phone or browser that can't start WebGL still has to get the scouting (Dec 20: one WebGL failure used to stop the whole site)
        b = await p.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--disable-webgl", "--disable-webgl2", "--disable-3d-apis"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
        for name, h, sel in [("event prep", "#event-64351-2360A", "#prep-out .pm-sec"), ("team", "#team-2360C", "#result"), ("plan", "#plan-2360A-2360C-355T-321H", "#plan-out")]:
            pg = await ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.goto(SITE + h)
            try:
                await pg.wait_for_function(f"(document.querySelector('{sel}')?.innerText || '').length > 200", timeout=30000)
            except Exception:
                problems.append(f"no WebGL {name}: the page stayed empty")
            problems.extend(f"no WebGL {name}: {e[:200]}" for e in errs)
            print(f"  no WebGL {name}: {'ok' if not errs else f'{len(errs)} errors'}")
            await pg.close()
        await b.close()

asyncio.run(main())
compare_with_live()
if problems:
    print("\nThe site check failed:"); [print(" -", x) for x in problems]; sys.exit(1)
print("Site check passed.")
