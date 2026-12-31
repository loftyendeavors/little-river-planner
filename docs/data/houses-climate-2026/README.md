# Little River Farm houses: 2025–26 climate data and analysis

These files are the data behind the analysis that issues #824 (doors) and #826 (climate readings) rest on, in `loftyendeavors/little-river-planner`. Everything here was computed from HeadGrower's graph data (2-minute logs) and outside weather on Dec 19, 2026.

**What is not here:** the raw 2-minute logs. They were read from HeadGrower's Graph tab in the browser and reduced to the daily and hourly summaries below; only those summaries were saved (the hourly table for Houses A and B was read again and added on Dec 21). To get the raw log again, use HeadGrower's graph export, or wait for the Houses service to keep the full log (see #826, "Data it needs").

## Houses and record lengths
| House | Controller heat | Backup heat | Record |
|---|---|---|---|
| Production House A (Rimol 26×48, tomatoes) | Reznor UDX 200 on Heat 1 | Second UDX 200 on its own thermostat at 40 °F | Jan 22 – Feb 9 2026, then Mar 31 – Dec 19 2026 |
| Production House B (Rimol 26×48) | Reznor UDX 200 on Heat 1 | Second UDX 200 on its own thermostat at 40 °F | Feb 26 – Dec 19 2026 |
| Glass GH | Heat 1 / Heat 2 | Backup heater, always at 50 °F (since autumn 2026) | Jun 3 2025 – Dec 19 2026 |

All three houses have no data for Jun 9–11 2026. HeadGrower logs only the controller's heat outputs, never the backups.

## Files

### `data/` (inputs, as saved during the analysis)
- `house_a_daily.csv`. Dates are MM-DD, all in 2026. Columns:
  - `n`: count of 2-minute rows that day.
  - `mean`, `min`, `max`: inside temperature, °F.
  - `day` (10:00–16:00) and `night` (20:00–05:00): mean temperature, °F.
  - `rh`, `rhday`, `rhnight`: relative humidity, %.
  - `rh85h`, `rh95h`: hours at RH ≥ 85% and ≥ 95%.
  - `vpdday`: mean VPD by day, kPa.
  - `h1h`, `h2h`: hours of Heat 1 and Heat 2.
  - `c1h`: hours of Cool 1 (the louvers).
  - `ventday`: mean commanded vent % by day. This is the controller's command, not a measured opening.
  - `t90h`, `t95h`: hours ≥ 90 °F and ≥ 95 °F.
  - `sp`: mean set point, °F.
  - `ll`: light reading, where present.
- `house_b_daily.csv`: the same columns, with full dates.
- `houses_ab_hourly_2026.csv` (added Dec 21, 2026, for #349): Houses A and B, hourly, Apr 1 – Dec 1 2026, read from HeadGrower's Graph tab. Columns:
  - `house`, `utc_hour`, `local_date`, `local_hour` (the log's own timestamp, not the controller's clock, which drifts).
  - `temp_f`, `rh_pct`: the hour's mean of the 2-minute readings. `readings`: how many humidity readings are in it.
  - No rows for Jun 8 (afternoon) to Jun 12 (morning) in both houses, or Apr 15 to 22 in House B (one stray hour on Apr 19). House B's early April hours hold 1 to 9 readings, not 30. One blank hour on Nov 1.
- `season_days_2026.csv` (added Dec 22, 2026, for #1021): one row a house a day, Apr 2 – Nov 12, from the 2-minute log. Beside `houses_daily_inside_outside.csv` it is what the season rules read. The greenhouse service writes the same fields for new days.
  - `night_open`: share of the night (20:00–05:00) a vent or the louvers were open. `sun_mj`: the day's solar radiation, MJ/m².
  - House A only: `h1_day`, Heat 1 hours in the DIF and DAY stages; `h1_at_66` to `h1_at_74`, those hours while the house already stood at that temperature.
  - `set_day`, `set_night`: day and night set points, °F.
- `glass_daily.csv`: full dates, fewer columns (no humidity sensor): `date, n, mean, min, max, day, night, h1h, h2h, c1h, ventday, t90h, t95h, sp`.
- `hya_daily.csv` (Feb 15 – Dec 19 2026, dates MM-DD) and `hya_daily_2025.csv` (Jun 1 2025 – Feb 14 2026, full dates): outside weather, Hyannis airport (HYA) hourly METAR from the Iowa Environmental Mesonet. Columns:
  - `n`: hourly reports that day.
  - `omean`, `omin`, `omax`, °F.
  - `oday` (10–16 h) and `onight` (20–05 h), °F.
  - `ormean`, `ornight`: outside RH, %.
  - `oclearnight`: share of the night's hours reported clear.
- `sun_raw.txt`: tokens `MM-DD:solar_mj:precip_in` for Mar 25 – Nov 26 2026. Daily solar radiation (MJ/m²) and precipitation (in) from IEM reanalysis at 41.63 N, 70.39 W.
- `a_profile.txt`: House A hour-of-day means by month, one line per month: `M:24 temperatures|24 RH values`.
- `a_hourly_metrics.txt`: House A per-day metrics computed from the 2-minute log, Mar 31 – Nov 15 2026.
  - `gt85`, `gt90`, `gt95`, `lt60`: hours above 85/90/95 °F and below 60 °F.
  - `vlo`, `vok`, `vhi`: hours with VPD < 0.4, 0.4–0.9 and > 1.5 kPa.
  - `lmrun`: longest run, in hours, at RH ≥ 85% between 50 and 90 °F (the leaf-mould rule).
  - `gmwet`: hours at RH ≥ 95% between 55 and 75 °F (the grey-mould proxy; no leaf-wetness sensor).
  - `rampF`, `rampHr`, `rampRH`: morning ramp.
  - `heatVent`: hours with heat and vent on together.
  - `heatDay`, `heatNight`: heater hours by day and by night.
  - `dawnHr`: heater hours before sunrise.
  - After the `#MH` line: per-month grids (`month|temps|rh|vpd|heat1%`, 24 values each) for months 4–11.

### `results/` (outputs)
- `houses_daily_inside_outside.csv`: all three houses joined to outside weather, one row per house per day. The columns are those above plus `dday`, `dnight` and `dmax` (inside minus outside, °F).
- `house_a_2026_daily_tomato_metrics.csv`: 220 days × 32 columns. The module-ready daily table for House A's tomato season.
- `house_a_2026_hour_by_month.json`: hour-by-month grids (`tempF`, `rh`, `vpd_kPa`, `heat1_pct`), plus `sunrise_h` and `sunset_h` (local clock hours, mid-month, Apr–Nov).
- Charts (PNG):
  - `inside_vs_outside_2026.png`, `house_a_tomato_climate_2026.png`: the analysis figures.
  - `hist_a_*.png`: the six History-tab charts (temperature by hour, heater by hour, VPD by hour, season strip, disease calendar, weekly stress). They show the content, not the final look; the look follows the round 20 chart rules in #826.
- `damp_nights_2026.csv` and `damp_night_count.cjs` (added Dec 21, 2026, for #349): each night of Apr 1 – Nov 30 2026 against four candidate damp-night lines, judged by `js/diseaseweather.js` as it stands, and the script that makes it.
  - `h85`, `h90`: hours at or above 85% and 90%. `wetEff`: estimated wet-leaf hours. `f85`, `f90`, `fWet`, `fLeaf`: 1 when that line fired (4 h at 85%; 4 h at 90%; 5 estimated wet hours at 55–77 °F, the gray mold rule; 8 h at 85% two nights running at 50–90 °F, the leaf mold rule).
  - The night runs from sunset to two hours after sunrise. Tomato rules are used in both houses, with the double-poly leaf-cooling figures.
  - House B's nights of Jul 6, Jul 7, Sep 12 and Sep 13 fire nothing because the rules read 99% all night as a stuck sensor. House A read 95–99% on the wettest of them, so it was probably real. The planner now counts a steady 99% as wet (#1018); the csv is the count made before that.
- `log.md`: every calculation in order (the full notebook and the PNG charts are in the zip handed over in the claude.ai chat, not in the repository).

## Methods and constants
- **VPD:** 0.6108·exp(17.27T/(T+237.3))·(1 − RH/100), with T in °C.
- **Heating signature:** Heat 1 hours per day regressed on (set point − outside mean). A 0.34 h/°F (r² 0.61), B 0.27, Glass 0.21 (r² 0.69).
- **Light target** (starting value from the farm's steering notes): 24-h mean °C = 18 + 0.2 × (MJ − 5), clipped to 18–24 °C. The 5 MJ anchor is an assumption.
- **Disease rules:**
  - Leaf mould: ≥ 85% RH for 4 h at 50–90 °F. The humidity and the temperatures are the [University of Minnesota's](https://extension.umn.edu/disease-management/tomato-leaf-mold); its page gives no number of hours. The 4 hours are Orisha's (#349). The planner's own line, picked from the counts above, is 8 h at 85% five nights running (`docs/product/houses.md`).
  - Grey mould: 8 wet hours at 55–75 °F (UMass). "Wet" means RH ≥ 95%.
- **Gas:** 2.0 therms per heater hour × $1.977 per therm.
- **Sunrise and sunset:** NOAA approximation for 41.63 N, 70.39 W.
- **Model skill, leave one week out:**
  - Heater hours: MAE 1.43 h on a 6.3 h mean (A), 1.26 on 6.9 (Glass).
  - Daily inside high: MAE 2.7–3.4 °F.
  - Hours at RH ≥ 85%: no better than persistence.

## Caveats
- No door state was recorded in 2025–26. An open door and a heater that is not heating look alike in this data; see Sep 14–25 2026 in House A.
- Vent % is commanded, not measured.
- Outside data is the airport's, not the farm's own sensor.
- House B's backup was inferred from the house warming with no controller heat. It ran with the house at 69–74 °F.
