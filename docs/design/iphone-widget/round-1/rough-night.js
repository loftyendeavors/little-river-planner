const V = [58, 55, 51, 48, 46, 45, 43, 42, 41, 44, 50], HRS = ["8", "", "10", "", "12", "", "2", "", "4", "", "6"];
const INK = "#FFFFFF", GRAY = "#CFE3E4", FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const t = (s, font, weight = "regular", o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
widget = { layout: 2, initialState: {}, render(ctx) {
  const f = ctx.family, W = ctx.width, H = ctx.height, h = f === "small" ? 66 : 80;
  const ridge = (k, s) => { const q = V.map((v, i) => [i / 10, 1 - ((v - 34) / 26) * k - s]); return [["M", 0, 1], ["L", ...q[0]], ...q.slice(1).map(([x, y], i) => { const [a, b] = q[i], m = (a + x) / 2; return ["C", m, b, m, y, x, y]; }), ["L", 1, 1], ["Z"]]; };
  return VStack({ containerBackground: { linear: ["#17505E", "#0A2B36"], from: "top", to: "bottom" }, tint: INK, color: INK, fullBleed: true, spacing: 0, ...FULL }, ZStack({ align: "topLeading", width: W, height: H, frameAlign: "topLeading" },
    Path({ d: ridge(0.8, 0.12), width: W, height: h, offset: { x: 0, y: H - h }, fill: "#2B7A6A" }), Path({ d: ridge(0.62, 0), width: W, height: h, offset: { x: 0, y: H - h }, fill: "#174F43" }),
    VStack({ align: "leading", spacing: 0, offset: { x: 20, y: 20 } }, t("House A tonight", 15, "semibold"), t("41°", 48, "bold")),
    f === "small" ? null : VStack({ align: "trailing", spacing: 4, width: 130, frameAlign: "trailing", offset: { x: W - 150, y: 20 } }, t("Lowest at 4 am", 15), t("19° outside", 15, "regular", { color: GRAY }))));
} };
