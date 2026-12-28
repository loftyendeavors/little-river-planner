"""Puts the drawing into an app folder: python3 -I patch.py <app folder>"""
import pathlib, shutil, sys
app, here = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).parent
def swap(name, *pairs):
    f = app / name; s = f.read_text()
    for a, b in pairs:
        assert s.count(a) == 1, (name, s.count(a), a[:60])
        s = s.replace(a, b)
    f.write_text(s)
shutil.copy(here / 'winterlight.js', app / 'js')
with open(app / 'css/app.css', 'a') as f: f.write('\n' + (here / 'winterlight.css').read_text())
swap('index.html', ('<script src="js/cardyear.js"></script>', '<script src="js/winterlight.js"></script>\n<script src="js/cardyear.js"></script>'))
swap('js/cropcard.js', ("  // ── the figures of a planting ──\n", """  /** Where the likely days come from, and that the plan stays as it is. */
  function whyLight(x, light, anchor) {
    if (pop) return shutPop();
    const at = anchor.getBoundingClientRect(), first = x.r.first, where = first < light.from ? `${K.dayDiffWords(light.from, first)} before these days` : first > light.to ? `${K.dayDiffWords(first, light.to)} after these days` : 'inside these days';
    pop = h('div.gc-pop.gc-why', { role: 'dialog', 'aria-label': 'By winter light' },
      h('p', `First ripe about ${light.words}`),
      h('p', `The plan says ${day(first)}, ${where}. It stays as it is.`),
      h('p', `Counted from the sowing day, ${day(x.sow)}, by how much daylight its first 12 weeks get.`),
      h('p.than', 'From full-size tomatoes in heated houses in Connecticut. Not checked against a crop of yours yet.'));
    document.body.append(pop);
    const size = pop.getBoundingClientRect();
    pop.style.left = K.clamp(Math.min(at.left - 16, C.box.getBoundingClientRect().right - size.width), 8, root.innerWidth - 8 - size.width) + 'px';
    pop.style.top = (at.bottom + 8 + size.height > root.innerHeight - 8 ? at.top - 8 - size.height : at.bottom + 8) + 'px';
    return null;
  }

  // ── the figures of a planting ──
"""), ("live && +y.out !== +x.out));\n    return cells;", """live && +y.out !== +x.out));
    const light = root.LRFWinterLight.of(y);
    if (light) {
      const cell = K.cell('Likely, by winter light', light.words, { press: a => whyLight(y, light, a), key: 'light', title: 'Where this comes from' });
      cell.classList.add('gc-light');
      cells.push(cell);
    }
    return cells;"""))
swap('js/mapcard.js', ("return [head, h('p.np-led', card.led),", """const x = card.planting && root.LRFCardKit.read(root.LRFApp.state.engine.planting(card.planting)), light = x && root.LRFWinterLight.of(x);
    return [head, h('p.np-led', card.led), light ? h('p.np-led-light', 'Likely from ', h('b', light.words), ', by winter light') : null,"""))
