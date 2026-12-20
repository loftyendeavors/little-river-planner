<!-- claude-science-folder-record: Claude Science rewrites this file after each cell until you edit it; keep your own notes in another file -->
# Claude Science log

What Claude ran in this folder and what those runs asked of Claude Science, oldest first, written by Claude Science from its records. `notebook.ipynb` beside this file holds the cells themselves with their outputs; the cell numbers here are the notebook's.
Environment prj-p-eegtnqjhrjh6-py: not built: Claude saw no package request succeed in this conversation; Python cells ran on the compute service's own Python.
Not recorded: which of your files a cell opened, and the conversation itself.
Not listed: a cell that was refused outright, such as one in a language that this machine does not have.
Opening `notebook.ipynb` in JupyterLab, or following a link or path in it or in this file, can run code that a cell wrote, as you; a copy in an empty folder that cells do not write, with JupyterLab started there, lowers that risk and does not end it.

## Conversation 1 · 2026-12-19

```text
15:04  cell 1 · Python · 0.4 s — Load house and outside daily tables, merge, compute core metrics
15:04  cell 2 · Python · 0.0 s — Monthly summaries, passive buffering, heat signature, overheating, humidity
15:05  cell 3 · Python · 0.0 s — Passive lift, heat signatures, overheating thresholds, anomalies
15:05  cell 4 · Python · 0.0 s — Humidity risk nights, uncontrolled heat days in B, gas estimate per degree
15:06  cell 5 · Python · 1.3 s — Draw 4-panel inside-vs-outside figure
       wrote results/inside_vs_outside_2026.png
15:06  cell 6 · Python · 0.9 s — Redraw figure with layout fixes
       wrote results/inside_vs_outside_2026.png
15:07  cell 7 · Python · 0.0 s — Save merged daily inside/outside table
       wrote results/houses_daily_inside_outside.csv
15:11  cell 8 · Python · 0.5 s — Test predictive skill of simple daily models with leave-one-week-out cross-validation
       (the kernel had been replaced before this cell: earlier variables were gone)
15:17  cell 9 · Python · failed after 0.4 s — House A tomato season vs crop-steering targets
       KeyError: "['rhday'] not in index"
       (the kernel had been replaced before this cell: earlier variables were gone)
15:17  cell 10 · Python · 1.1 s — Rebuild House A table, dawn ramp from profile, draw tomato figure
       wrote results/house_a_tomato_climate_2026.png
15:17  cell 11 · Python · 0.6 s — Redraw tomato figure with layout fixes
       wrote results/house_a_tomato_climate_2026.png
15:18  cell 12 · Python · 0.7 s — Final redraw with label positions moved off lines
       wrote results/house_a_tomato_climate_2026.png
15:25  cell 13 · Python · 0.4 s — House A hourly tomato metrics: disease windows, stress, VPD, pre-dawn heating, sunrise
       (the kernel had been replaced before this cell: earlier variables were gone)
15:25  cell 14 · Python · 0.0 s — Check heat delivered per heater-hour at night by month (Sept heater question)
15:26  cell 15 · Python · 1.4 s — Draw history-tab charts: hour-by-month heatmaps for temperature, heater and VPD
       wrote results/hist_a_heater_by_hour.png, results/hist_a_temp_by_hour.png, results/hist_a_vpd_by_hour.png
15:26  cell 16 · Python · failed after 0.3 s — Draw season strip, disease calendar and weekly stress charts
       IndexError: only integers, slices (:), ellipsis (...), numpy.newaxis (None) and integer or boolean arrays are valid i…
       wrote results/hist_a_season_strip.png
15:27  cell 17 · Python · failed after 0.4 s — Redraw season strip and finish disease calendar and weekly stress charts
       NameError: name 'Patch' is not defined
       wrote results/figures/5-1-yrjbjn.png, results/hist_a_season_strip.png
15:27  cell 18 · Python · 0.5 s — Finish disease calendar and weekly stress charts
       wrote results/hist_a_disease_calendar.png, results/hist_a_stress_weekly.png
15:27  cell 19 · Python · 0.0 s — Save module-ready data: daily tomato metrics and month-by-hour grids for House A
       wrote results/house_a_2026_daily_tomato_metrics.csv, results/house_a_2026_hour_by_month.json
15:32  cell 20 · Python · 0.0 s — Read sunrise and sunset by month from the saved House A data
```

<!--
These last lines are Claude Science's own, so that Vim and Neovim
take no words of this log for their settings.
-->
