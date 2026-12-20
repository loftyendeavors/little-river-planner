# Water, feed and crop steering: the style standard

**The owner's word, Dec 19, 2026, 5:22 pm:** "save the visual work you've done as a standard for style for the rest of development for this module im pleased with it for now". This page is that standard. Every new screen, card or chart in the module follows it: Water, Feed, Clocks, the zone charts, meters, the season, the house pages and the phone. That includes screens not yet drawn, such as the clock controller page and leak checks. A change to this page is the owner's choice, made the same way as any visual change (`AGENTS.md` §3).

The drawings in this folder are the reference. Where this page and a drawing differ, the drawing wins, and this page is corrected.

## 1. Look

| Thing | Standard |
|---|---|
| Font | Instrument Sans (400, 500, 600, 700), system-ui fallback |
| Page ground | `#e6ece8`; cards white, radius 14–22 px, a soft shadow, no border unless the card is selected (2.5 px ink ring) |
| Ink / text | ink `#13241c`, soft `#5d6c64`, mute `#66756d`; hairlines `#d9e2dc`, pale rows `#eef2ef` |
| The one action colour | deep green `#15803d` (pale `#e3f1e7`). A dark key (`#13241c`, white words) is the one press that matters on a card; secondary keys are white with a light edge |
| Root-zone states | Too dry `#b4471a`, Getting dry `#a8650f`, Ideal `#15803d`, Too wet `#1f5a99`; band fills dry `#f1d3b3`, ideal `#cfe8d6`, wet `#cfe0f3` (or `#d6e5f5`) |
| Held back / at its max | amber `#a8650f` in words, pale amber `#f6e3bf` |
| A steer (a deliberate move) | violet `#6b4fa0`, pale `#efeaf7` |
| Needs you | red-orange `#c2410c` numbers 1, 2, 3 on the card and the map: the only numbered badges |
| Water runs | blue `#3f7fc0` / `#1d4f8a` |
| A leak | true red `#d92d20` (words `#b42318`, pale `#fdecea`) with a white drop, **only for leaks** (owner's choice, Dec 19, 2026, 8:23 pm). On the map: Possible a red ring, Likely solid and pulsing (a soft ring growing and fading every 2 s, still under reduce motion), Found solid with square corners. It is never a number |

- **Nothing dashed or dotted, anywhere** (Dec 19, 1:07 pm). Forecast is a **straight arrow above** the days it covers, never a curve.
- **No orange seal or count on a badge**: "one reading" is said in words beside it.
- The direction badge (water drop or element letter with chevrons) says which way and how much: one chevron a little, two a lot, a bar for no change. Its word sits beside it ("More, a little · one reading").
- The Dosatron is drawn as a D14MZ2 (blue bell housing, ported body, injector with its ratio ring) over its stock tanks, level in %.
- Real plant pictures (the crop balance strips, the turgor tomato) and the walk's leak pictures are photographic, rendered with the plant kit in the same light. Everything else is drawn flat.
- The only thing that moves on a map at rest is a Likely leak's pulse.

## 2. Type

| Use | Size |
|---|---|
| Page title | 30 px bold |
| Card title | 17 px bold |
| Lead figure | 21 to 32 px bold |
| State word (Too dry, Ideal) | 30 px bold, phone 25 |
| Labels and keys | 12.5 to 15 px |
| Chart figures and scales | 10 px on the laptop, 10.5 px on the phone, **never smaller** |
| Notes | 12 to 13 px, muted |

Sentence case everywhere: titles, chips, keys ("Approve the week", "Mark refill point"). A subtitle sits close behind its title, after a "·".

## 3. Words

One way to write each thing (the word sheet on `R21.dc.html`, section 1):

- **Every figure has its unit:** 42 min, 42 min a day, +60 min, 3 min × 10 runs (a bag zone), 14 min × 3 runs (a house), 0.18 in, 1.10 in a week, 154 ppm, 1.25 lb, 17.6 gal, 62% of usable water. A leading zero always (0.18, never .18). A unit is said once over a column of figures.
- **Times** without ":00": 6 am, 10:42 am. **Dates** in full: Friday, July 2; March 14; a short slot may say Fri 10:42 am.
- **"·"** only between two short facts on one line; a sentence uses commas.
- **Plain names:** No change (never Keep or keeps), readings (never inputs), forecast (never ahead), No test, Mark full, Mark refill point, Meter scale, at its max.
- **Crop balance:** Spindly · Lean · Balanced · Lush · Bullish, one word a step; the slider's knob shows where in it.
- Names and titles are clear, direct and not cheeky.

## 4. Charts

- **Every chart has a scale**, its figures on small white chips so a line never runs through them.
- **The zone chart:** % of usable water against the zone's bands (Too wet, Ideal, Refill, Too dry), labelled at the right; the forecast arrow above; meter readings as hollow dots. Under it, **day bars from zero, drawn to scale** against the zone's hard maximum a day ("max 90 min a day" on the top line), each bar's minutes over it, "off" on the line. The right-hand column gives the clock's setting, a gap, then the inches.
- **The strip** (Too dry · Ideal · Too wet) with a hollow dot for now and a solid dot for where it ends. Key: "Root zone: ○ now → ● Sunday", with the marks drawn, not typed.
- **Pills:** grey for last week, green for this week with its chevrons; "at its max" in amber words where the hard maximum holds a suggestion back. No lid bars.
- **Feed:** every element on one ppm axis; the crop's aim as a pale band at least 9 px tall, its range under the letter; the ppm after the fill and the change above the bar.
- **The season:** each evening in its band's colour, steers as marks over their weeks, one-offs as amber drops, and the share of evenings in Ideal as the lead figure. Counts follow the chart's order: too wet, getting dry, too dry.

## 5. Layout and behaviour

- **Glance first, press for more:** each card leads with one figure and one line; the detail opens on press or hover.
- **One press per card** that matters; "Why" opens the reasoning.
- Cards keep their own height: no empty card stretched beside a long one.
- **The phone is simple:** one column, one figure a row, nothing runs off the side; laptop-only pages (Clocks setup, Equipment) say so.
- **The map at rest carries no lines;** pointing at one thing lights what belongs to it, with one card in a corner.
- **Offline is shown as offline since a time,** never as sent; what waits for a clock is listed with Cancel.

## 6. Checks before a drawing is shown

`source/tools/shoot.py` renders every board at 1440 and 390 px and fails on: a script error, a failed request, overlapping labels, text outside its drawing, an old word, any dashed or dotted mark, sideways scroll on a phone page, or phone text under 10.5 px. A drawing is then looked at by eye.
