const DAY = { rows: [["Salad mix", 18, "lb"], ["Tomatoes", 35, "lb"], ["Radishes", 12, "lb"], ["Kale", 8, "lb"]] };
const INK = "#13241C", GRAY = "#4D5F55", FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const t = (s, font, weight = "regular", o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
widget = { layout: 2, initialState: {}, render(ctx) {
  const f = ctx.family, W = ctx.width, R = DAY.rows, sum = R.reduce((n, r) => n + r[1], 0), top = Math.max(...R.map(r => r[1]));
  const root = { containerBackground: { linear: ["#FCFDFA", "#ECF1EB"], from: "top", to: "bottom" }, tint: "#1F6B41", color: INK, align: "leading", spacing: 0, padding: 4, ...FULL };
  const fig = HStack({ spacing: 5, align: "baseline" }, t(sum, 48, "bold"), t("lb", 20, "semibold")), G = { linear: ["#3F8261", "#0C3325"], from: "leading", to: "trailing" };
  const line = (r, w, h) => ZStack({ align: "leading", width: w, height: h }, Rectangle({ width: w, height: h, fill: "#DBEAD9" }), Rectangle({ width: w * r[1] / top, height: h, fill: G }));
  if (f === "small") return VStack(root, t("To pick today", 15, "semibold"), fig, Spacer({ minLength: 0 }), t("4 crops", 15, "regular", { color: GRAY }), VStack({ padding: { top: 8 } }, HStack({ spacing: 0, clip: "capsule" }, R.map((r, i) => Rectangle({ width: (W - 40) * r[1] / sum, height: 14, fill: ["#1F6B41", "#0C3325", "#4F9068", "#94C5A0"][i] })))));
  return HStack({ ...root, spacing: 16, align: "top" }, VStack({ align: "leading", spacing: 0, width: 104, frameAlign: "leading" }, t("To pick today", 15, "semibold"), fig, t("4 crops", 15, "regular", { color: GRAY })),
    VStack({ spacing: 0, ...FULL }, R.map(r => HStack({ spacing: 8, height: 30 }, t(r[0], 15, "regular", { width: 76, frameAlign: "leading" }), HStack({ clip: "capsule" }, line(r, 62, 12)), t(r[1], 15, "semibold", { width: 28, frameAlign: "trailing", monospacedDigit: true })))));
} };
