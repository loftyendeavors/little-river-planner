// A drawing with made-up jobs: the next job, how much of it, where, and how far along the day is.
const DAY = {
  jobs: [
    { do: "Pick salad mix", n: "18", unit: "lb", at: "South garden, beds 3 and 4" },
    { do: "Sow basil", n: "6", unit: "trays", at: "Nursery" },
    { do: "Plant kale", n: "120", unit: "plants", at: "Long field, bed 6" },
    { do: "Pick radishes", n: "40", unit: "bunches", at: "Long field, bed 2" },
    { do: "Pot up peppers", n: "72", unit: "pots", at: "Glass greenhouse" },
  ],
  done: 3,
  week: [["Fri", 8], ["Sat", 4], ["Sun", 2], ["Mon", 9], ["Tue", 6], ["Wed", 5], ["Thu", 7]],
  tomorrow: [{ do: "Pick tomatoes", n: "35", unit: "lb", at: "House A" }],
};
const INK = "#FFFFFF", GRAY = "#C9DDD0", GREEN = "#A9D8B7", DONE = "#8FCBA2B8", LATE = "#FF9A6B", FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const GROUND = { linear: ["#236B49", "#0C3325"], from: "top", to: "bottom" };
const t = (s, font, weight = "regular", o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const say = (s, o = {}) => t(s, 15, "regular", { color: GRAY, ...o });
const count = (n, one) => n + " " + one + (n === 1 ? "" : "s");
widget = {
  layout: 2,
  initialState: { day: DAY },
    render(ctx) {
    const d = ctx.state.day, f = ctx.family, W = ctx.width, all = d.jobs.length + d.done, next = d.jobs[0], over = !next, job = next ?? { n: "Done", unit: "", at: count(d.done, "job") + " finished" }, later = over ? d.tomorrow : d.jobs.slice(1), left = d.jobs.length;
    const status = over ? (f === "small" ? count(d.done, "job") + " finished" : count(d.week[1][1], "job") + " tomorrow") : job.late ? "Late since " + job.late : d.asOf ? "As of " + d.asOf : count(left, "job") + " left";
    const figure = HStack({ spacing: 5, align: "baseline" }, t(job.n, 48, "bold", { contentTransition: "numericText", accentable: true, minScale: 0.7 }), job.unit ? t(job.unit, 20, "semibold") : null);
    // One bar for the day: what is done, the job in hand, what is left. Told apart by strength as well as color, for a tinted Home Screen.
    const bar = w => { const one = w / all, part = (n, fill) => (n > 0 ? Rectangle({ width: one * n, height: 14, fill }) : null);
      return HStack({ spacing: 0, width: w, clip: "capsule", label: d.done + " of " + all + " jobs done" }, part(d.done, DONE), part(over ? 0 : 1, job.late ? LATE : INK), part(all - d.done - 1, "#FFFFFF30")); };
    const state = (o = {}) => say(status, { color: job.late && !over ? LATE : GRAY, weight: job.late && !over ? "semibold" : "regular", ...o });
    const root = { containerBackground: GROUND, tint: GREEN, color: INK, align: "leading", spacing: 0, padding: 4, ...FULL };
    const title = over ? "Today" : job.do;
    if (f === "small") return VStack(root, t(title, 15, "semibold", { minScale: 0.85 }), figure, Spacer({ minLength: 0 }), state(), VStack({ padding: { top: 8 } }, bar(W - 40)));
    const lead = VStack({ align: "leading", spacing: 0, ...(f === "medium" ? { width: W - 164 } : { maxWidth: "infinity" }), frameAlign: "leading" }, t(title, 17, "semibold"), figure, say(job.at, { minScale: 0.8 }));
    if (f === "medium") {
      const after = later.slice(0, 2);
      return VStack(root, HStack({ align: "top", spacing: 16 }, lead,
        VStack({ align: "leading", spacing: 12, width: 108, frameAlign: "leading" }, after.map(j => VStack({ align: "leading", spacing: 2 }, t(j.do, 15, "semibold", { minScale: 0.85 }), say(j.n + " " + j.unit))))),
        Spacer({ minLength: 0 }), HStack({ spacing: 16 }, bar(W - 164), state({ width: 108, frameAlign: "leading", minScale: 0.75 })));
    }
    // The week as one ridge, as high as each day has jobs. Its edge passes through every day's own figure.
    const H = 92, top = Math.max(...d.week.map(x => x[1])), col = (W - 40) / 7, at = i => [(20 + (i + 0.5) * col) / W, 0.56 - 0.5 * d.week[i][1] / top], p = d.week.map((_, i) => at(i));
    const hill = [["M", 0, 1], ["L", 0, p[0][1]], ["L", ...p[0]], ...p.slice(1).map(([x, y], i) => { const [a, b] = p[i], m = (a + x) / 2; return ["C", m, b, m, y, x, y]; }), ["L", 1, p[6][1]], ["L", 1, 1], ["Z"]];
    const rows = later.slice(0, 3).map(j => HStack({ height: 32, spacing: 8 }, t(j.do, 15, "regular", { maxWidth: "infinity", frameAlign: "leading" }), t(j.n + " " + j.unit, 15, "semibold", { monospacedDigit: true })));
    return VStack({ ...root, fullBleed: true, padding: 0 },
      VStack({ align: "leading", spacing: 0, padding: { top: 20, horizontal: 20 }, maxWidth: "infinity", frameAlign: "leading" },
        ZStack({ align: "topTrailing", maxWidth: "infinity" }, lead, state({ height: 20 })),
        VStack({ padding: { top: 12, bottom: 6 } }, bar(W - 40)), rows),
      Spacer({ minLength: 0 }),
      ZStack({ align: "topLeading", width: W, height: H + 26 },
        Path({ d: hill, width: W, height: H, offset: { x: 0, y: 26 }, fill: { linear: ["#5FA57B", "#2A6E4C"], from: "top", to: "bottom" }, label: "Jobs each day this week" }),
        d.week.map(([n, v], i) => t(v, 15, "semibold", { width: col, offset: { x: 20 + i * col, y: 26 + p[i][1] * H - 22 } })),
        d.week.map(([n], i) => t(n, 15, i ? "regular" : "semibold", { width: col, offset: { x: 20 + i * col, y: H + 26 - 40 } }))));
  },
  lockScreen: {
    circular: ctx => { const d = ctx.state.day, n = d.jobs.length; return Gauge({ value: d.done, max: n + d.done, valueLabel: String(n), label: "Jobs left", style: "circularCapacity" }); },
    rectangular: ctx => { const d = ctx.state.day, j = d.jobs[0] ?? d.tomorrow[0]; return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text(j.do, { font: 15, weight: "semibold", lineLimit: 1 }), Text(j.n + " " + j.unit + (d.jobs.length ? "" : " tomorrow"), { font: 15, lineLimit: 1 }), Text(d.jobs.length ? count(d.jobs.length, "job") + " left" : "Done for today", { font: 15, color: "secondary", lineLimit: 1 })); },
    inline: ctx => { const d = ctx.state.day, j = d.jobs[0]; return Text(j ? j.do + ", " + j.n + " " + j.unit : "Done for today"); },
  },
};
