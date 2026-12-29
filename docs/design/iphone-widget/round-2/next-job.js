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
const INK = "#FFFFFF", SOFT = "#D2E7DA", DIM = "#AFD2BE", LEAF = "#86CFA2", LATE = "#FF9159", LINE = "#FFFFFF1F", FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const GROUND = { linear: ["#2A7852", "#165A3F", "#074630"], from: "topLeading", to: "bottomTrailing" };
const t = (s, font, weight = "regular", o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const soft = (s, o = {}) => t(s, 15, "regular", { color: SOFT, ...o });
const count = (n, one) => n + " " + one + (n === 1 ? "" : "s"), amount = j => j.n + " " + j.unit;
widget = {
  layout: 2,
  initialState: { day: DAY },
  render(ctx) {
    const d = ctx.state.day, f = ctx.family, W = ctx.width, left = d.jobs.length, all = left + d.done, over = !left, job = d.jobs[0], late = !over && job.late;
    const later = d.jobs.slice(1), ahead = later.length ? later : d.tomorrow, isTomorrow = !later.length;
    const status = late ? "Late since " + late : d.asOf ? "As of " + d.asOf : over ? count(d.done, "job") + " finished" : count(left, "job") + " left";
    const state = (o = {}) => soft(status, late ? { color: LATE, weight: "semibold", ...o } : o);
    const title = size => t(over ? "Today" : job.do, size, "semibold", { minScale: 0.85 });
    const figure = HStack({ spacing: 6, align: "baseline" }, t(over ? "Done" : job.n, 48, "semibold", { contentTransition: "numericText", accentable: true, minScale: 0.7 }), over ? null : t(job.unit, 20, "regular", { color: SOFT }));
    // The day in one line: done, the job in hand, still to do. Told apart by strength as well as color, for a tinted Home Screen.
    const bar = w => {
      const parts = [[d.done, { color: LEAF, opacity: 0.8 }], [over ? 0 : 1, late ? LATE : INK], [Math.max(0, left - 1), "#FFFFFF2E"]].filter(p => p[0]), one = (w - 3 * (parts.length - 1)) / all;
      return HStack({ spacing: 3, width: w, label: d.done + " of " + all + " jobs done" }, parts.map(([n, fill]) => Capsule({ width: one * n, height: 10, fill })));
    };
    const root = { containerBackground: GROUND, tint: LEAF, color: INK, align: "leading", spacing: 0, padding: 4, ...FULL };
    if (f === "small") return VStack(root, title(15), figure, Spacer({ minLength: 0 }), state({ minScale: 0.85 }), VStack({ padding: { top: 9 } }, bar(W - 40)));
    const lead = VStack({ align: "leading", spacing: 0, ...(f === "medium" ? { width: W - 164 } : { maxWidth: "infinity" }), frameAlign: "leading" }, title(17), figure, soft(over ? status : job.at, { minScale: 0.8 }));
    if (f === "medium") {
      const pair = j => VStack({ align: "leading", spacing: 2 }, t(j.do, 15, "medium"), soft(amount(j), { color: DIM }));
      return VStack(root, HStack({ align: "top", spacing: 16 }, lead,
        VStack({ align: "leading", spacing: 10, width: 108, frameAlign: "leading" }, isTomorrow ? [t("Tomorrow", 15, "semibold"), pair(ahead[0])] : ahead.slice(0, 2).map(pair))),
        Spacer({ minLength: 0 }), HStack({ spacing: 16 }, bar(W - 164), over ? soft(count(d.week[1][1], "job"), { width: 108, frameAlign: "leading" }) : state({ width: 108, frameAlign: "leading", minScale: 0.75 })));
    }
    // The week as one ridge, as high as each day has jobs. Its edge passes under every day's own figure.
    const H = 92, top = Math.max(...d.week.map(x => x[1])), col = (W - 40) / 7, p = d.week.map(([, v], i) => [(20 + (i + 0.5) * col) / W, 0.54 - 0.5 * v / top]);
    const ridge = [["M", 0, 1], ["L", 0, p[0][1] + 0.03], ["Q", p[0][0] / 2, p[0][1], ...p[0]], ...p.slice(1).map(([x, y], i) => { const [a, b] = p[i], m = (a + x) / 2; return ["C", m, b, m, y, x, y]; }), ["Q", (1 + p[6][0]) / 2, p[6][1], 1, p[6][1] + 0.03], ["L", 1, 1], ["Z"]];
    const line = (name, much, weight) => VStack({ spacing: 0 }, Rectangle({ height: 1, fill: LINE, maxWidth: "infinity" }), HStack({ height: 32, spacing: 8 }, t(name, 15, weight, { maxWidth: "infinity", frameAlign: "leading" }), soft(much, { monospacedDigit: true, color: DIM })));
    const rows = isTomorrow ? [line("Tomorrow", count(d.week[1][1], "job"), "semibold"), ...ahead.slice(0, 2).map(j => line(j.do, amount(j), "regular"))] : ahead.slice(0, 3).map(j => line(j.do, amount(j), "regular"));
    const day = (i, y, s, now) => t(s, 15, now ? "semibold" : "regular", { width: col, offset: { x: 20 + i * col, y } });
    return VStack({ ...root, fullBleed: true, padding: 0 },
      VStack({ align: "leading", spacing: 0, padding: { top: 20, horizontal: 20 }, maxWidth: "infinity", frameAlign: "leading" },
        ZStack({ align: "topTrailing", maxWidth: "infinity" }, lead, over ? null : state({ height: 20 })),
        VStack({ padding: { top: 10, bottom: 12 } }, bar(W - 40)), rows),
      Spacer({ minLength: 0 }),
      ZStack({ align: "topLeading", width: W, height: H + 24 },
        Path({ d: ridge, width: W, height: H, offset: { x: 0, y: 24 }, fill: { linear: ["#5DB382", "#2A7A55", "#17573D"], from: "top", to: "bottom" }, label: "Jobs each day this week" }),
        d.week.map(([, v], i) => day(i, 24 + p[i][1] * H - 22, v, !i)), d.week.map(([n], i) => day(i, H - 14, n, !i))));
  },
  lockScreen: {
    circular: ctx => { const d = ctx.state.day, n = d.jobs.length; return Gauge({ value: d.done, max: n + d.done, valueLabel: String(n), label: "Jobs left", style: "circularCapacity" }); },
    rectangular: ctx => { const d = ctx.state.day, j = d.jobs[0] ?? d.tomorrow[0]; return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text(j.do, { font: 15, weight: "semibold", lineLimit: 1 }), Text(amount(j) + (d.jobs.length ? "" : " tomorrow"), { font: 15, lineLimit: 1 }), Text(d.jobs.length ? count(d.jobs.length, "job") + " left" : "Done for today", { font: 15, color: "secondary", lineLimit: 1 })); },
    inline: ctx => { const d = ctx.state.day, j = d.jobs[0]; return Text(j ? j.do + ", " + amount(j) : "Done for today"); },
  },
};
