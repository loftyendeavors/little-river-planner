// Your day in order. A scheduled task writes the day; the photos come from the planner's own photo store.
const INK = "#FFFFFF", SOFT = "#E3F1E7", DIM = "#B9D9C6", LEAF = "#8FD6A9", LATE = "#FFB085", FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const GROUND = { linear: ["#124F39", "#0E4531", "#083726"], from: "top", to: "bottom" };
const STORE = "https://lrf-chef-link.thelittleriverfarmcapecod.workers.dev/photos/", PLANNER = "https://loftyendeavors.github.io/little-river-planner/";
const t = (s, font, weight = "regular", o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
/** A crop's photo, cut to a box. bare: the share of the photo that is empty at its two sides, so it is drawn that much larger. */
const photo = (o, w, h, size, corner) => ZStack({ width: w, height: h, cornerRadius: corner ?? 0 }, Image(STORE + o.photo + "-" + size + ".jpg", { mode: "fill", media: true, width: w, height: h, scale: 1 / (1 - (o.bare ?? 0)), label: "Photo of the crop" }));
const UP = 6.85, DOWN = 18.25, A = 6, B = 19, r3 = n => Math.round(n * 1000) / 1000;
/** The working day as one small window of sky: the sun where it is, rain where it falls, and the hours that set the order written under it. */
const sky = (w, d) => {
  const h = 34, X = q => (q - A) / (B - A) * w, Y = q => h + 2 - Math.sin(Math.PI * Math.min(1, Math.max(0, (q - UP) / (DOWN - UP)))) * (h - 9), P = (x, y) => [r3(x / w), r3(y / h)], sc = k => { const x = Math.sin(k * 91.7) * 43758.5; return x - Math.floor(x); };
  const arc = Array.from({ length: 41 }, (_, i) => UP + (DOWN - UP) * i / 40).map((q, i) => [i ? "L" : "M", ...P(X(q), Y(q))]), sx = X(d.time), sy = Y(d.time), drops = []; let a = 0, b = 0;
  if (d.rain) { a = X(d.rain[0]); b = Math.min(w, X(d.rain[1])); const n = Math.round((b - a) / 3.4); for (let i = 0; i < n; i++) { const x = a + 4 + (b - a - 6) * (i + .2 + sc(i + 3) * .6) / n, y = 3 + sc(i + 40) * (h - 16), L = 7 + sc(i + 80) * 4; drops.push(["M", ...P(x, y)], ["L", ...P(x - L * .28, y + L)]); } }
  return VStack({ align: "leading", spacing: 0, width: w, height: 54, frameAlign: "topLeading" },
    ZStack({ align: "topLeading", frameAlign: "topLeading", width: w, height: h, cornerRadius: 10 },
      Rectangle({ width: w, height: h, fill: { linear: ["#1F6F82", "#3E9AAA", "#4BA6B2", "#3E9AAA", "#1F6F82"], from: "leading", to: "trailing" } }),
      Path({ d: [...arc, ["Z"]], width: w, height: h, fill: "#FFFFFF1F" }), Path({ d: arc, width: w, height: h, stroke: "#FFFFFF73", lineWidth: 1.2 }),
      d.rain ? Rectangle({ width: b - a, height: h, offset: { x: a, y: 0 }, fill: "#0E3A4CD9" }) : null,
      d.rain ? Path({ d: drops, width: w, height: h, stroke: "#DDF1F5", lineWidth: 1.3, lineCap: "round", opacity: .8, label: "Rain" }) : null,
      Circle({ width: 24, height: 24, offset: { x: sx - 12, y: sy - 12 }, fill: "#FFE3A44D" }), Circle({ width: 13, height: 13, offset: { x: sx - 6.5, y: sy - 6.5 }, fill: "#FFF0C9", label: "The sun now" }),
      d.marks.map(([q, , , hot]) => Rectangle({ width: 2, height: h, offset: { x: X(q) - 1, y: 0 }, fill: hot ? LATE : INK }))),
    ZStack({ align: "topLeading", frameAlign: "topLeading", width: w, height: 20 }, d.marks.map(([q, say, side, hot]) => t(say, 13, "semibold", { width: 110, frameAlign: side, color: hot ? LATE : SOFT, offset: { x: side === "trailing" ? X(q) - 109 : X(q) - 1, y: 3 } }))));
};
const bar = (d, w, h = 5) => { const g = 3, one = (w - g * (d.all - 1)) / d.all; return HStack({ spacing: g, width: w, label: "Jobs done" }, Array.from({ length: d.all }, (_, i) => Capsule({ width: one, height: h, fill: i < d.done ? LEAF : i === d.done ? (d.now.hot ? LATE : INK) : "#FFFFFF40" }))); };
/** When it is due. A press opens the job in the planner. */
const pill = (o, font) => Link(PLANNER, Text(o.by, { font, weight: "bold", color: o.hot ? "#3A1604" : "#0A3A28", height: 32, padding: { horizontal: 13 }, background: o.hot ? LATE : "#FFFFFF", clip: "capsule", lineLimit: 1 }));
/** The job over its photo. The photo stays clear on top; only the ground under the words is dark. */
const hero = (o, w, h, big, foot) => {
  const large = big > 20, name = o.do.length > (large ? 22 : 12) ? big - (large ? 5 : 3) : big;
  return ZStack({ align: "topLeading", frameAlign: "topLeading", width: w, height: h, background: foot ? "#0A3A29" : "#124F39", clip: "rect" }, photo(o, w, h - 2, large ? 1280 : 640),
    Rectangle({ width: w, height: h, fill: { linear: ["#06301F00", "#06301F00", "#06301F66", "#0A3A29D9", foot ? "#0A3A29F5" : "#124F39"], from: "top", to: "bottom" } }),
    VStack({ align: "leading", spacing: 1, width: w, height: h, frameAlign: "topLeading", padding: { top: 14, leading: large ? 20 : 16, trailing: 8, bottom: large ? 12 : 14 } }, pill(o, large ? 15 : 13), Spacer({ minLength: 0 }),
      t(o.do, name, "bold", { lineLimit: large ? 1 : 2, lineGap: 0 }), large ? t(o.much + ", " + o.where, 17, "semibold", { minScale: .75 }) : [t(o.much, 15, "semibold"), t(o.where, 15, "regular", { color: SOFT })],
      large && o.why ? t(o.why, 15, "semibold", { color: o.hot ? LATE : SOFT }) : null, foot ? VStack({ padding: { top: 8 } }, foot) : null));
};
widget = {
  layout: 2, initialState: { d: null }, refreshMinutes: 60,
  async load(ctx) { const d = storage.get("data", null); if (d && d.now && Array.isArray(d.next)) ctx.state.d = d; },
  render(ctx) {
    const d = ctx.state.d, f = ctx.family, W = ctx.width, H = ctx.height, root = { fullBleed: true, containerBackground: GROUND, tint: LEAF, color: INK, ...FULL, align: "topLeading" };
    if (!d) return VStack({ ...root, padding: 20, align: "leading" }, t("Your day", 20, "bold"), t("Jobs come soon", 15, "regular", { color: SOFT }), Spacer());
    if (f === "small") return ZStack(root, hero(d.now, W, H, 20, bar(d, W - 32)));
    if (f === "medium") {
      const w = 150, rw = W - w, wet = d.marks.find(m => /rain|dry/.test(m[1])), row = r => HStack({ spacing: 8, width: rw - 28, height: 44, frameAlign: "leading" }, photo(r, 34, 36, 640, 9), VStack({ align: "leading", spacing: 1, maxWidth: "infinity", frameAlign: "leading" }, t(r.do, 15, "semibold", { minScale: .8 }), t(r.much + ", " + r.by, 13, "regular", { color: r.hot ? LATE : DIM, minScale: .85 })));
      return ZStack(root, HStack({ spacing: 0, align: "top", width: W, height: H }, hero(d.now, w, H, 20), VStack({ spacing: 0, align: "leading", width: rw, height: H, padding: { top: 14, bottom: 14, horizontal: 14 }, frameAlign: "topLeading" },
        d.next.slice(0, 2).map(row), Spacer({ minLength: 0 }), HStack({ spacing: 6, height: 18 }, wet ? Icon("cloud-rain", { font: 15, style: "fill", color: "#9BD3DE" }) : null, t(wet ? wet[1][0].toUpperCase() + wet[1].slice(1) : d.late ? d.late + " late" : "Dry all day", 13, "semibold", { color: wet && wet[3] ? LATE : SOFT })), VStack({ padding: { top: 6 } }, bar(d, rw - 28)))));
    }
    const tall = f !== "large", w = W - 40, rows = d.next.slice(0, tall ? 5 : 3), row = r => HStack({ spacing: 12, height: tall ? 44 : 34, width: w, frameAlign: "leading" }, photo(r, tall ? 44 : 38, tall ? 36 : 30, 640, 8), t(r.do + ", " + r.much, 15, "semibold", { maxWidth: "infinity", frameAlign: "leading", minScale: .75 }), t(r.by, 15, "regular", { color: r.hot ? LATE : DIM }));
    return VStack({ ...root, containerBackground: "#124F39", spacing: 0, align: "leading", frameAlign: "topLeading" }, hero(d.now, W, tall ? 250 : 158, 28),
      VStack({ spacing: 0, align: "leading", padding: { top: 14, horizontal: 20, bottom: 15 }, background: GROUND, ...FULL, frameAlign: "topLeading" }, d.time ? sky(w, d) : null, VStack({ spacing: 0, padding: { top: 4 } }, rows.map(row)), Spacer({ minLength: 0 }), bar(d, w)));
  },
  lockScreen: {
    circular: ctx => { const d = ctx.state.d; return d ? Gauge({ value: d.done, max: d.all, valueLabel: String(d.all - d.done), label: "Jobs left", style: "circularCapacity" }) : Icon("plant", { label: "Your day" }); },
    rectangular: ctx => { const o = ctx.state.d?.now; return o ? VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text(o.do + ", " + o.much.split(" ")[0], { font: 15, weight: "semibold", lineLimit: 1, minScale: .75 }), Text(o.where, { font: 15, lineLimit: 1 }), Text(o.by, { font: 15, weight: "semibold", lineLimit: 1 })) : Text("Jobs come soon"); },
    inline: ctx => { const o = ctx.state.d?.now; const all = o ? o.do + " " + o.by.toLowerCase() : "Your day"; return Text(all.length > 24 ? o.do : all); },
  },
};
