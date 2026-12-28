"""The pictures and the film of this round, drawn over the planner's own Today on the made-up farm.
usage: python3 shots.py <app> <out> [pictures | film]"""
import sys, subprocess, shutil
from pathlib import Path
app, out, what = sys.argv[1], Path(sys.argv[2]), (sys.argv[3:] or ["pictures"])[0]
H = Path(__file__).resolve().parent
REPO = next(p for p in H.parents if (p / "tests/river_check.py").exists())
src = (REPO / "tests/river_check.py").read_text()
sys.argv = ["river_check.py", app]
exec(compile(src[:src.index("with sync_playwright() as pw:")], "river", "exec"))
out.mkdir(exist_ok=True)

def dress(page, moves=False):
    page.evaluate("m => { window.MOVES = m; }", moves)
    page.add_style_tag(path=str(H / "draw.css"))
    page.add_script_tag(path=str(H / "draw.js"))

PICK = """() => {
  const eng = LRFApp.seenEngine(), T = LRFSowView.tasks();
  const p = eng.plan.plantings.find(p => { const r = eng.calc(p); return r && eng.isSoilBed(r.b) && /tomato/i.test(r.c.name) && LRFMap.places([r.b]).length; });
  const r = eng.calc(p), v = eng.variety(p.varietyId);
  const near = T.find(t => t.half === 'field' && t.line.open?.length) || T[0], pics = LRFScoutPics.of([{ ...near, half: 'field', garden: eng.gardenOf(r.b), area: eng.gardenOf(r.b), line: { ...near.line, crop: r.c, variety: v, name: v?.name || r.c.name, open: [{ p, r }] } }]);
  const bar = LRFUI.h('div.lead-bar', LRFUI.h('i', { style: { width: '66%' } }, '40 lb picked'), LRFUI.h('i', '20 to go'));
  return { pics, bar, name: r.c.name.toLowerCase().replace(/^(\\w+) tomato.*/, '$1 tomatoes'), place: `${eng.gardenOf(r.b).name}, bed ${r.b.bed}` };
}"""

with sync_playwright() as pw:
    c = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium", args=["--no-sandbox"])
    if what == "pictures":
        new = c.new_page
        c.new_page = lambda **k: new(**k, device_scale_factor=2)
        for w in (390, 1440):
            page = day_page(c, w)
            hk = lambda n: page.locator(f'[data-hook="{n}"]')
            shot = lambda k: (page.wait_for_timeout(700), page.screenshot(path=str(out / f"{w}-{k}.png")))
            if w == 390:
                shot("0-today")
            hk("guide-start").click(); shot("0-before")
            page.close()
            page = day_page(c, w); dress(page)
            hk("guide-start").click(); shot("1-first")
            hk("guide-no").click(); page.wait_for_timeout(700); shot("2-field")
            hk("guide-no").click(); shot("3-many")
            hk("guide-yes").click(); shot("4-warned")
            hk("guide-yes").click(); page.wait_for_timeout(800)
            for _ in range(24):
                if hk("guide-yes").inner_text() == "Close": break
                hk("guide-yes").click(); page.wait_for_timeout(800)
            print(w, page.evaluate("[document.scrollingElement.scrollTop, ...[...document.querySelectorAll('*')].filter(e => e.scrollTop > 5).map(e => e.id + '.' + e.className + ' ' + e.scrollTop)]"))
            page.evaluate("() => { document.scrollingElement.scrollTop = 0; document.querySelectorAll('main, #swWrap, .np, .np-today, #tkRows').forEach(e => { e.scrollTop = 0; }); }")
            shot("5-ended")
            page.close()
            page = day_page(c, w); dress(page); hk("guide-start").click(); page.wait_for_timeout(700)
            page.evaluate("""() => { const x = (%s)(); window._x = x; standIn({ pics: x.pics, title: 'Pick tomatoes', amount: '20 lb', sub: x.place, more: x.bar, ask: 'How many pounds?', no: 'None yet', yes: 'Type the pounds' }); }""" % PICK)
            shot("6-pick")
            page.evaluate("""() => { const x = _x; standIn({ pics: x.pics, title: 'Pick tomatoes', amount: '20 lb', sub: x.place, more: x.bar, ask: '22 lb, is that right?', no: 'No', yes: 'Yes, save 22 lb' }); }""")
            shot("7-pick-said")
            page.close()
    else:
        ctx = c.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, timezone_id="America/New_York", record_video_dir=str(out / "raw"), record_video_size={"width": 390, "height": 844})
        class B:
            def new_page(self, **k): return ctx.new_page()
        page = day_page(B(), 390); dress(page, True)
        hk = lambda n: page.locator(f'[data-hook="{n}"]')
        page.wait_for_timeout(1200); hk("guide-start").click(); page.wait_for_timeout(2200)
        for k in ["no", "yes", "yes", "yes", "yes", "yes"]:
            b = hk("guide-" + k)
            if not b.is_visible(): break
            b.click(); page.wait_for_timeout(2300)
        path = page.video.path(); ctx.close()
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(path), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart", str(out / "film.mp4")], check=True)
    c.close()
server.shutdown()
print("errors", errors)
