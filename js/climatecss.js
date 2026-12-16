/* The Climate page's styles. They are the owner's Houses page's own, brought over with its look kept as it was (his word, Dec 15, 2026:
 * "no front end rebuild"), cut down to the parts that came, and then what the planner's frame adds (from ":host" on). js/climateview.js
 * puts them in the page's shadow root: there they cannot restyle the planner, nor the planner them. So they stand here and not in
 * css/app.css, and some of their sizes are not on the planner's scale: tools/scale.mjs leaves this one file alone, and says why.
 */
(function (root) {
  'use strict';
  root.LRFClimateCss = String.raw`
.cl { --ground: #eff1ee; --ground-deep: #e0e4df; --ink: #13241c; --ink-a: 19 36 28; --ink-2: #36453d; --muted: #647069; --raised: #ffffff; --line: rgb(var(--ink-a) / 0.13); --line-soft: rgb(var(--ink-a) / 0.07); --track: rgb(var(--ink-a) / 0.065); --tint: rgb(var(--ink-a) / 0.05); --tint-2: rgb(var(--ink-a) / 0.09); --flag: #e4521b; --flag-deep: #b83a0b; --flag-soft: #fbe3d8; --good: #2f7d4f; --warn: #855806; --warn-soft: #f6ecd2; --bad: #b43a2a; --frost: #4a82a3; --heat: #d9a441; --body: "Instrument Sans", "Segoe UI", system-ui, -apple-system, sans-serif; --type-11: 11px; --type-13: 13px; --type-15: 15px; --type-18: 18px; --type-24: 24px; --type-32: 32px; --corner-4: 4px; --corner-8: 8px; --corner-12: 12px; --corner-20: 20px; --corner-pill: 999px; --space-4: 4px; --space-8: 8px; --space-12: 12px; --space-16: 16px; --space-24: 24px; --space-32: 32px; --control: 32px; --control-in: 28px; --control-phone: 44px; --shadow-rest: 0 0 0 1px rgb(var(--ink-a) / 0.06), 0 1px 1px rgb(var(--ink-a) / 0.04), 0 2px 5px -1px rgb(var(--ink-a) / 0.06); --shadow-card: 0 0 0 1px rgb(var(--ink-a) / 0.05), 0 1px 1px rgb(var(--ink-a) / 0.03), 0 4px 8px -2px rgb(var(--ink-a) / 0.05), 0 14px 32px -10px rgb(var(--ink-a) / 0.12); --shadow-float: 0 0 0 1px rgb(var(--ink-a) / 0.07), 0 2px 4px rgb(var(--ink-a) / 0.06), 0 12px 24px -6px rgb(var(--ink-a) / 0.16), 0 36px 72px -18px rgb(var(--ink-a) / 0.34); --raised-btn: 0 0 0 1px rgb(var(--ink-a) / 0.05), 0 1px 2px rgb(var(--ink-a) / 0.14), 0 3px 6px -2px rgb(var(--ink-a) / 0.12); --speed-press: 140ms; --speed-move: 200ms; --ease: cubic-bezier(0.23, 1, 0.32, 1); --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1); --gap-plate: 12px; color-scheme: light; }
*, *::before, *::after { box-sizing: border-box; }
.cl { margin: 0; }
.cl { background: var(--ground); color: var(--ink); font: var(--type-15)/1.4 var(--body); letter-spacing: -0.003em; text-rendering: optimizeLegibility; -webkit-font-smoothing: antialiased; font-variant-numeric: tabular-nums; }
button, input, select { font: inherit; color: inherit; letter-spacing: inherit; }
button { cursor: pointer; }
h2, h3, h4, p, ul, ol { margin: 0; padding: 0; }
ul, ol { list-style: none; }
:focus-visible { outline: 2px solid var(--flag); outline-offset: 2px; }
::selection { background: rgb(228 82 27 / 0.22); }
[hidden] { display: none !important; }
* { scrollbar-width: thin; scrollbar-color: rgb(var(--ink-a) / 0.24) transparent; }
h2, h3 { letter-spacing: -0.022em; }
.btn { display: inline-flex; align-items: center; justify-content: center; gap: var(--space-8); min-height: var(--control); padding: 0 var(--space-12); border: 0; border-radius: var(--corner-8); background: var(--raised); box-shadow: var(--shadow-rest); color: var(--ink); font: 600 var(--type-13)/1 var(--body); white-space: nowrap; transition: background-color var(--speed-press) var(--ease), box-shadow var(--speed-press) var(--ease), scale var(--speed-press) var(--ease); }
.btn:hover { background: color-mix(in oklab, var(--raised) 94%, var(--ink)); }
.btn:active { scale: 0.975; }
.btn.main { background: var(--ink); color: #fff; box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.14), 0 1px 2px rgb(var(--ink-a) / 0.35), 0 4px 10px -3px rgb(var(--ink-a) / 0.35); }
.btn.main:hover { background: color-mix(in oklab, var(--ink) 88%, #fff); }
.btn.quiet { background: none; box-shadow: none; }
.btn.quiet:hover { background: var(--tint); }
.btn.ring { box-shadow: inset 0 0 0 1px var(--line); }
.btn:disabled { opacity: 0.45; cursor: default; scale: none; }
.in .btn, .card .btn { min-height: var(--control-in); }
.icon-btn { width: var(--control); height: var(--control); display: grid; place-items: center; border: 0; padding: 0; border-radius: var(--corner-pill); background: none; color: var(--ink-2); transition: background-color var(--speed-press) var(--ease); }
.icon-btn:hover:not(:disabled) { background: var(--tint); }
.icon-btn:disabled { opacity: 0.4; cursor: default; }
.icon-btn svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.dot { display: inline-block; width: 7px; height: 7px; border-radius: var(--corner-pill); background: var(--c, var(--muted)); flex: none; }
.ok { --c: var(--good); }
.watch { --c: var(--warn); }
.alert { --c: var(--bad); }
.silent { --c: var(--muted); }
.link { border: 0; background: none; padding: 0; color: inherit; font: inherit; text-decoration: underline; text-decoration-color: rgb(var(--ink-a) / 0.35); text-underline-offset: 2px; text-align: left; }
.link:hover { text-decoration-color: currentColor; }
.muted { color: var(--muted); }
.tag { display: inline-flex; align-items: center; min-height: 22px; padding: 0 var(--space-8); border-radius: var(--corner-pill); background: var(--track); color: var(--muted); font: 500 var(--type-11)/1 var(--body); white-space: nowrap; }
.pill { display: inline-flex; align-items: center; gap: 6px; min-height: var(--control); padding: 0 var(--space-12); border: 0; border-radius: var(--corner-pill); background: var(--track); color: var(--ink-2); font: 600 var(--type-13)/1 var(--body); white-space: nowrap; }
button.pill:hover { background: var(--tint-2); }
.pill .n { display: inline-grid; place-items: center; min-width: 20px; height: 18px; padding: 0 6px; border-radius: var(--corner-pill); background: var(--flag-deep); color: #fff; font: 600 var(--type-11)/1 var(--body); }
.card { background: var(--raised); border-radius: var(--corner-20); box-shadow: var(--shadow-card); min-width: 0; min-height: 0; position: relative; }
.card h3 { font: 700 var(--type-18)/1.2 var(--body); letter-spacing: -0.026em; }
.frost { display: inline-flex; align-items: center; gap: 6px; font-size: var(--type-13); color: var(--ink-2); }
.frost i { width: 14px; border-top: 1.5px dashed var(--frost); }
.cap { font: 500 var(--type-11)/1.3 var(--body); color: var(--muted); }
.none { font-size: var(--type-13); color: var(--muted); }
.state { display: inline-flex; align-items: center; gap: 6px; font: 600 var(--type-13)/1 var(--body); color: var(--ink-2); white-space: nowrap; }
.plan { border: 0; padding: 0; background: none; display: block; border-radius: var(--corner-12); }
.week { border-top: 1px solid var(--line-soft); padding-top: var(--space-8); min-width: 0; }
.week svg { display: block; width: 100%; overflow: visible; }
.next { border-top: 1px solid var(--line-soft); padding-top: var(--space-12); display: grid; gap: var(--space-8); align-content: start; }
.sheet:focus { outline: none; }
.next .t { font: 600 var(--type-15)/1.3 var(--body); letter-spacing: -0.01em; }
.sent { font-size: var(--type-13); color: var(--ink-2); }
.sent:empty { display: none; }
.t-date { display: flex; align-items: center; gap: var(--space-4); }
.date-read { display: grid; grid-template-columns: auto auto; align-items: center; column-gap: var(--space-8); min-width: 236px; padding: var(--space-4) var(--space-8); border: 0; border-radius: var(--corner-8); background: none; text-align: left; }
.date-read:hover { background: var(--tint); }
.sun { grid-row: 1 / span 2; width: 30px; height: 30px; }
.date-big { font: 700 var(--type-24)/1 var(--body); letter-spacing: -0.03em; white-space: nowrap; display: flex; align-items: center; gap: var(--space-8); }
.date-big .tag { font-weight: 600; letter-spacing: 0; }
.date-sub { font: 500 var(--type-11)/1.3 var(--body); color: var(--muted); white-space: nowrap; margin-top: 3px; }
.night { font-size: var(--type-13); color: var(--ink-2); }
.night em { font-style: normal; color: var(--muted); margin-left: var(--space-8); }
table.tbl { width: 100%; border-collapse: collapse; font-size: var(--type-13); }
.tbl th { font: 550 var(--type-11)/1.25 var(--body); color: var(--muted); text-align: right; padding: var(--space-4) var(--space-8); border-bottom: 1px solid var(--line); white-space: nowrap; }
.tbl td { text-align: right; padding: 6px var(--space-8); border-bottom: 1px solid var(--line-soft); white-space: nowrap; }
.tbl th:first-child, .tbl td:first-child { text-align: left; padding-left: 0; }
.tbl tbody tr:hover > td { background-color: rgb(var(--ink-a) / 0.028); }
dl.ctrl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px var(--space-16); font-size: var(--type-13); margin: 0; }
dl.ctrl dt { color: var(--muted); white-space: nowrap; }
dl.ctrl dd { margin: 0; color: var(--ink); }
.sheet { position: fixed; left: 50%; top: 50%; translate: -50% -50%; width: min(var(--w, 760px), calc(100vw - 2 * var(--gap-plate))); max-height: calc(100vh - 48px); display: grid; grid-template-rows: auto minmax(0, 1fr) auto; background: var(--raised); border-radius: var(--corner-20); box-shadow: var(--shadow-float); overflow: hidden; opacity: 0; scale: 0.96; transition: opacity var(--speed-move) var(--ease), scale var(--speed-move) var(--ease); }
.sheet.on { opacity: 1; scale: 1; }
.sheet-head { padding: var(--space-24) var(--space-24) var(--space-8); }
.sheet-head h2 { font: 700 var(--type-18)/1.2 var(--body); letter-spacing: -0.025em; }
.sheet-head p { font-size: var(--type-13); color: var(--muted); margin-top: var(--space-4); }
.sheet-body { overflow-y: auto; padding: var(--space-8) var(--space-24) var(--space-16); display: grid; gap: var(--space-16); align-content: start; }
.sheet-foot { display: flex; align-items: center; gap: var(--space-8); padding: var(--space-12) var(--space-24) var(--space-16); box-shadow: 0 -1px 0 var(--line-soft); }
.sheet-foot .sp { flex: 1; }
.qrow { display: grid; gap: var(--space-8); }
.qrow h5 { margin: 0; font: 500 var(--type-13) var(--body); color: var(--muted); }
@media (prefers-reduced-motion: reduce) {
  .btn, .sheet { transition: none; scale: none !important; }
}
.scene { position: absolute; inset: 0; border-radius: var(--corner-20); overflow: hidden; background: #dfe7ea; box-shadow: var(--shadow-card); isolation: isolate; contain: layout paint; }
.scene canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; outline: none; touch-action: pan-y; cursor: grab; }
.scene.hovering canvas { cursor: pointer; }
.scene.swiping canvas { cursor: grabbing; }
.scene.open canvas { touch-action: none; cursor: grab; }
.scene.open.dragging canvas { cursor: grabbing; }
.scene.flying, .scene.open { position: fixed; inset: auto; z-index: 62; box-shadow: none; }
.scene::after { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; box-shadow: inset 0 0 0 1px rgb(var(--ink-a) / 0.06); z-index: 3; }
.labs { position: absolute; inset: 0; pointer-events: none; z-index: 2; }
.lab { position: absolute; left: 0; top: 0; pointer-events: auto; gap: 6px; border: 0; color: var(--ink); text-align: left; white-space: nowrap; will-change: transform; }
.lab:hover, .lab.hl { box-shadow: 0 0 0 1.5px rgb(var(--ink-a) / 0.45), var(--shadow-rest); }
.lab-n { font: 600 var(--type-11)/1.2 var(--body); color: var(--ink-2); }
.lab-t { font: 700 var(--type-13)/1 var(--body); letter-spacing: -0.02em; }
.lab-t small { font-size: 0.7em; font-weight: 600; color: var(--ink-2); vertical-align: 0.42em; margin-left: 1px; }
.lab-t.fcv { color: var(--ink-2); }
.lab::after { content: ""; position: absolute; top: 100%; width: 1px; height: var(--stem, 8px); background: rgb(255 255 255 / 0.85); box-shadow: 0 0 0 0.5px rgb(var(--ink-a) / 0.1); }
.lab.off { opacity: 0; pointer-events: none; }
.scene-cap { position: absolute; left: var(--space-12); bottom: var(--space-8); z-index: 2; font: 500 var(--type-11)/1.2 var(--body); color: rgb(255 255 255 / 0.86); text-shadow: 0 1px 2px rgb(0 0 0 / 0.25); pointer-events: none; opacity: 0; transition: opacity var(--speed-move) var(--ease); }
.scene.open .scene-cap { opacity: 1; }
.flow-nav { position: absolute; left: 50%; bottom: 8px; translate: -50% 0; z-index: 2; display: flex; align-items: center; gap: 0; padding: 2px; border-radius: var(--corner-pill); background: rgb(255 255 255 / 0.88); box-shadow: var(--shadow-rest); transition: opacity var(--speed-move) var(--ease); }
.scene.open .flow-nav, .scene.flying .flow-nav { opacity: 0; pointer-events: none; }
.flow-nav .icon-btn { width: 26px; height: 26px; }
.flow-nav .icon-btn svg { width: 14px; height: 14px; }
.flow-dots { display: flex; align-items: center; }
.flow-dots button { width: 18px; height: 26px; border: 0; padding: 0; background: none; display: grid; place-items: center; border-radius: var(--corner-pill); }
.flow-dots i { display: block; width: 6px; height: 6px; border-radius: 3px; background: rgb(var(--ink-a) / 0.26); transition: width var(--speed-move) var(--ease), background-color var(--speed-move) var(--ease); }
.flow-dots button:hover i { background: rgb(var(--ink-a) / 0.5); }
.flow-dots button[aria-current="true"] i { width: 14px; background: var(--ink); }
.plan svg { display: block; overflow: visible; }
.ctip { position: absolute; z-index: 4; pointer-events: none; background: rgb(255 255 255 / 0.97); box-shadow: var(--shadow-card); font: 400 var(--type-11)/1.3 var(--body); white-space: nowrap; opacity: 0; transition: opacity var(--speed-press) var(--ease); }
.ctip.on { opacity: 1; }
.ctip b { display: block; font: 700 var(--type-15)/1.15 var(--body); color: var(--ink); letter-spacing: -0.01em; }
.ctip span + span::before { content: " · "; }
.ctip .fc-w { display: inline-block; margin-right: 6px; padding: 0 6px; border-radius: 999px; background: var(--track); color: var(--ink-2); font-weight: 600; }
.ctip .fc-w + span::before { content: none; }
.week text { font: 500 var(--type-11) var(--body); fill: var(--muted); font-variant-numeric: tabular-nums; }
.week text.v { fill: var(--ink); font-weight: 600; }
@keyframes stage-in { from { opacity: 0; } 30% { opacity: 1; } }
@keyframes panel-in { from { opacity: 0; transform: translateX(48px); } }
@keyframes stage-out { 40% { opacity: 1; } to { opacity: 0; } }
@keyframes panel-out { to { opacity: 0; transform: translateX(32px); } }
@media (prefers-reduced-motion: reduce) {
  .lab, .flow-dots i { transition: none; }
}
@media (max-width: 520px) {
  .cl.has3d .scene { box-shadow: var(--shadow-card); }
  .sun { width: 24px; height: 24px; }
  .t-date .icon-btn { display: none; }
  .t-date .btn { margin-left: auto; min-height: var(--control-in); }
  .sheet { top: auto; bottom: 0; width: 100%; border-radius: var(--corner-20) var(--corner-20) 0 0; max-height: 92vh; }
  .btn, .icon-btn { min-height: var(--control-phone); }
  .icon-btn { width: var(--control-phone); height: var(--control-phone); }
  .flow-nav .icon-btn { width: 34px; height: 34px; min-height: 0; }
  .flow-dots button { width: 22px; height: 34px; }
}
.plan text { font: 500 var(--type-11) var(--body); fill: var(--muted); font-variant-numeric: tabular-nums; }
.plan text.v { fill: var(--ink); font-weight: 600; }
.btn, .flow-nav .icon-btn { transition: background-color var(--speed-press) var(--ease), box-shadow var(--speed-press) var(--ease), scale 260ms cubic-bezier(0.34, 1.56, 0.64, 1), color var(--speed-press) var(--ease); }
.btn:active, .flow-nav .icon-btn:active { scale: 0.94; transition-duration: 60ms; }
.btn.ok { background: var(--good) !important; color: #fff; box-shadow: 0 1px 2px rgb(var(--ink-a) / 0.3), 0 4px 10px -3px rgb(47 125 79 / 0.5); opacity: 1 !important; }
@media (prefers-reduced-motion: reduce) {
  .btn { transition: none; }
}
.cap, .none, .date-sub, .tbl td, .next .t, .sent, .muted { font-weight: 500; }
.cap, .date-sub, .tbl th, .lab-n, .tag { font-size: 12px; }
.ctip { font-weight: 500; font-size: 13px; color: var(--ink-2); }
.mchart text { font: 500 12px var(--body); fill: var(--muted); font-variant-numeric: tabular-nums; }
.mchart text.ax { fill: var(--muted); font-weight: 500; }
.mchart text.s { fill: var(--ink-2); font-weight: 600; }
.mchart text.dy { fill: var(--ink-2); font-weight: 500; }
.ctip { padding: 7px 10px 8px; border-radius: var(--corner-12); }
.lab { display: grid; align-items: baseline; column-gap: var(--space-8); border-radius: var(--corner-12); box-shadow: var(--shadow-card); background: rgb(255 255 255 / 0.95); translate: none; transform-origin: 50% 100%; transition: opacity var(--speed-move) var(--ease), box-shadow var(--speed-press) var(--ease); }
.lab .lab-n { grid-column: 1 / -1; font: 700 var(--type-13)/1.2 var(--body); color: var(--ink); letter-spacing: -0.01em; display: flex; align-items: center; gap: 6px; }
.lab .lab-t { font: 700 24px/1 var(--body); letter-spacing: -0.03em; }
.lab .lab-t small { font-size: var(--type-13); vertical-align: 0.55em; }
.lab .state { display: inline-flex; font-size: 13px; font-weight: 600; }
.lab::after { left: 50%; }
@media (max-width: 520px) {
  .lab .lab-t { font-size: 18px; }
}
.lab { grid-template-columns: auto; row-gap: 1px; padding: 5px 11px 7px; }
.lab .state { position: absolute; left: calc(100% + 6px); bottom: 7px; padding: 4px 9px; border-radius: 999px; background: rgb(255 255 255 / 0.95); box-shadow: var(--shadow-rest); white-space: nowrap; transition: none; }
.mchart { position: relative; }
.mchart svg { display: block; overflow: visible; }
.tt-m { font: 500 var(--type-13)/1.45 var(--body); color: var(--ink-2); }
.tt-m b { color: var(--ink); }
@media (max-width: 520px) {
  dl.ctrl { grid-template-columns: minmax(0, auto) minmax(0, 1fr); }
  dl.ctrl dd { overflow-wrap: anywhere; }
}
.fs { display: grid; gap: 3px; }
.fs[hidden] { display: none; }
.fs small { font: 500 13px/1.2 var(--body); color: var(--muted); white-space: nowrap; }
.fs > b { font: 700 24px/1 var(--body); letter-spacing: -0.03em; color: var(--ink); white-space: nowrap; }
.sheet-foot .btn { min-height: 40px; padding: 0 18px; font-size: 15px; }
.sheet-foot .btn.main { min-width: 120px; }
@media (min-width: 521px) and (max-width: 900px) {
  .scene.open .scene-cap, .scene.open .labs { display: none; }
}
#nowBtn:disabled { opacity: 0.55; }
@media (pointer: coarse) {
  .flow-dots button, .flow-nav .icon-btn { position: relative; }
  .flow-dots button::after, .flow-nav .icon-btn::after { content: ""; position: absolute; left: 0; right: 0; top: 50%; height: 44px; translate: 0 -50%; }
}
@media (max-width: 520px) {
  .scene.open .scene-cap, .scene.open .labs { display: none; }
  .sheet-foot { padding: 12px 16px calc(14px + env(safe-area-inset-bottom)); }
  .sheet-foot .btn { min-height: 44px; }
  .sheet-foot .btn.main { min-width: 140px; }
  .sheet-head { padding: 22px 20px 6px; }
  .sheet-body { padding: 8px 20px 16px; }
}
.wx { display: grid; gap: 8px; }
.wx-alert { display: block; margin: 0; color: var(--ink-2); font: 500 var(--type-13)/1.4 var(--body); padding: 9px 12px; border-radius: var(--corner-8); background: var(--warn-soft); box-shadow: inset 0 0 0 1px rgb(133 88 6 / 0.22); }
.wx-alert b { font: 700 var(--type-15)/1.3 var(--body); color: var(--warn); }
.wx-alert span { display: block; margin-top: 2px; }
.wx-l { margin: 0; font: 500 var(--type-13)/1.4 var(--body); color: var(--ink-2); overflow-wrap: anywhere; }
.wx-l b { color: var(--ink); font-weight: 700; }
.wx-l b.fr { color: var(--frost); }
.wx-l.warn { color: var(--warn); font-weight: 600; }
.wx-l .k { display: inline-block; vertical-align: 1px; margin-right: 6px; }
.k.fr { width: 8px; height: 8px; border-radius: 50%; background: var(--frost); }
.est { display: inline-block; padding: 2px 7px; border-radius: 999px; background: var(--track); color: var(--muted); font: 500 11px/1.3 var(--body); white-space: nowrap; vertical-align: 1px; }
.wx-tbl td, .wx-tbl th { text-align: left; }
.sheet .wx-alert { margin: 0; }
@media (max-width: 520px) {
  .wx-strip { height: 188px; }
}
.mchart text.pt { font: 700 13px var(--body); fill: var(--ink); }
.mchart text.el { font: 600 11px var(--body); fill: var(--ink-2); }
.wx-strip { height: auto; min-height: 72px; }
.sheet .wx-strip { margin-top: 4px; }
.pill-btn { border: 0; font: inherit; color: inherit; cursor: pointer; }
.pill-btn svg { opacity: .6; margin-left: 2px; }
.pill-btn:hover svg { opacity: 1; }
.sheet { z-index: 90; }
.tiles { display: flex; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.tiles::-webkit-scrollbar { display: none; }
.tiles[hidden] { display: none; }
.wt { position: relative; height: 84px; border: 0; padding: 0; overflow: hidden; cursor: pointer; color: #fff; background: #12202c; scroll-snap-align: start; isolation: isolate; font: 600 13px/1.2 var(--body); }
.wt > svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; z-index: -1; }
.wt::after { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; }
.wt.on::after { box-shadow: inset 0 0 0 3px var(--flag); }
.wt-t { position: absolute; font: 600 13px/1.2 var(--body); white-space: nowrap; }
.wt-v { position: absolute; font: 700 24px/1 var(--body); letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
.wt-w { position: absolute; font: 600 11px/1.1 var(--body); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: left; }
.date-wx { grid-column: 2; font: 500 var(--type-11)/1.35 var(--body); color: var(--muted); white-space: normal; max-width: 300px; margin-top: 2px; }
.date-wx:empty { display: none; }
.time:not(.has-tiles) .date-wx { display: none; }
@media (prefers-reduced-motion: reduce) {
  .tiles * { animation: none !important; }
  .wt { transition: none; }
}
@media (max-width: 1180px) {
  .date-wx { display: none; }
}
.tiles { padding: 0; scroll-snap-type: none; }
.wt { flex: 1 1 0; min-width: 58px; max-width: 120px; border-radius: 12px; text-shadow: 0 1px 2px rgb(7 17 12 / 0.45); transition: none; }
.wt:hover { transform: none; }
.wt:hover::after { box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.55); }
.wt.on::after, .wt.on:hover::after { box-shadow: inset 0 0 0 2.5px var(--flag); }
.wt.fr:not(.on)::after { box-shadow: inset 0 0 0 1px rgb(217 240 252 / 0.8); }
.wt.al:not(.on)::after { box-shadow: inset 0 0 0 1px rgb(233 185 73 / 0.85); }
.wt-t { left: 7px; top: 6px; font-weight: 600; font-size: 11px; opacity: .95; }
.wt-v { left: 7px; bottom: 19px; font-size: 18px; }
.wt-w { left: 7px; bottom: 6px; font-weight: 500; font-size: 11px; opacity: .9; }
.wt-w.flag { font-weight: 700; opacity: 1; }
.wt.fr .wt-w.flag { color: #e6f6ff; }
.wt.al .wt-w.flag { color: #ffd98a; }
@media (max-width: 1180px) {
  .wt { flex: 0 0 76px; }
  .tiles { scroll-snap-type: x proximity; }
}
@media (max-width: 520px) {
  .wt { flex: 0 0 76px; height: 76px; }
}
.wt-t { text-shadow: 0 0 5px rgb(7 17 12 / 0.55), 0 1px 2px rgb(7 17 12 / 0.45); }
.note { display: grid; gap: 2px; }
.mchart text.s { font-size: 11.5px; }
.cl { --frame-max: 2200px; --scene-h: clamp(220px, 30vh, 400px); }
.cl { height: 100%; }
.cl { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; overflow: hidden; padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px); }
h2, h3, h4, h5, p, dl, dd, dt { margin: 0; }
.btn, .views button, .flow-nav .icon-btn { transition: background-color var(--speed-press) var(--ease), box-shadow var(--speed-press) var(--ease), color var(--speed-press) var(--ease), scale var(--speed-press) var(--ease); }
.btn:active, .views button:active, .flow-nav .icon-btn:active { scale: 0.975; transition-duration: var(--speed-press); }
.sp { flex: 1 1 auto; }
.top { margin: var(--gap-plate) auto 0; width: calc(100% - 2 * var(--gap-plate)); max-width: calc(var(--frame-max) - 2 * var(--gap-plate)); min-height: 48px; padding: var(--space-8) var(--space-8) var(--space-8) var(--space-16); background: var(--raised); border-radius: var(--corner-20); box-shadow: var(--shadow-card); display: flex; align-items: center; gap: var(--space-16); min-width: 0; position: relative; z-index: 70; }
.top-actions { margin-left: auto; display: flex; align-items: center; gap: var(--space-8); min-width: 0; flex: none; }
.views { position: relative; display: flex; align-items: center; gap: 2px; padding: var(--space-4); border-radius: var(--corner-pill); background: var(--track); min-width: 0; flex: 0 1 auto; overflow-x: auto; scrollbar-width: none; }
.views::-webkit-scrollbar { display: none; }
.views button { position: relative; z-index: 1; display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; padding: 0 var(--space-12); min-height: 26px; border-radius: var(--corner-pill); color: var(--ink-2); font: 600 var(--type-13)/1 var(--body); white-space: nowrap; }
.views button:hover { color: var(--ink); background: rgb(var(--ink-a) / 0.045); }
.views button[aria-pressed="true"] { background: var(--raised); color: var(--ink); box-shadow: var(--raised-btn); }
.views-sep { position: relative; z-index: 1; width: 1px; height: 16px; background: var(--line); margin: 0 var(--space-4); flex: none; }
.need-pill { gap: var(--space-8); }
.need-pill.hot .n { background: var(--bad); }
@media (min-width: 1500px) { .top .views { position: absolute; left: 50%; translate: -50% 0; } }
@media (max-width: 1100px) {
  .need-pill { padding: 0 var(--space-8); }
}
@media (max-width: 860px) {
  .top { flex-wrap: wrap; row-gap: var(--space-8); padding: var(--space-8) var(--space-8) var(--space-8) var(--space-12); }
  .top .views { order: 3; flex: 1 0 100%; }
  .top .views button { flex: 1 1 auto; justify-content: center; min-height: 32px; }
}
@media (max-width: 520px) {
  .top { gap: var(--space-8); }
  .top-actions { gap: var(--space-4); }
  .top .pill { padding: 0 var(--space-8); }
  .top #read svg { display: none; }
  .top .tag { display: none; }
  .top .views button { min-height: 36px; }
}
.desk { min-height: 0; min-width: 0; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; padding: var(--gap-plate) max(0px, calc(var(--gap-plate) - var(--sbw, 0px))) var(--gap-plate) var(--gap-plate); }
.ov { max-width: calc(var(--frame-max) - 2 * var(--gap-plate)); margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr) clamp(300px, 23vw, 372px); gap: var(--gap-plate); align-items: start; }
.ov-main { display: grid; gap: var(--gap-plate); min-width: 0; }
.scene-slot { display: none; position: relative; min-width: 0; height: var(--scene-h); }
.cl.has3d .scene-slot { display: block; }
.scene-slot:has(> .scene.open), .scene-slot:has(> .scene.flying) { z-index: 85 !important; }
@media (max-width: 1180px) {
  .cl { --scene-h: clamp(220px, 30vh, 320px); }
  .ov { grid-template-columns: minmax(0, 1fr); } .ov-main { order: 0; }
}
@media (max-width: 520px) { .cl { --scene-h: 224px; --gap-plate: 8px; } }
.hcs { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: var(--gap-plate); min-width: 0; }
.hc { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; cursor: pointer; }
.hc:hover { box-shadow: var(--shadow-card), 0 0 0 1px rgb(var(--ink-a) / 0.14); }
.hc.on { box-shadow: var(--shadow-card), 0 0 0 1.5px var(--flag); }
.hc-top { display: flex; align-items: flex-start; gap: var(--space-12); min-width: 0; }
.hc-id { display: grid; gap: 2px; min-width: 0; flex: 1 1 auto; }
.hc-name { justify-self: start; max-width: 100%; border: 0; background: none; padding: 0; text-align: left; font: 700 var(--type-18)/1.2 var(--body); letter-spacing: -0.022em; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border-radius: var(--corner-4); }
.hc-name:hover { text-decoration: underline; text-decoration-color: rgb(var(--ink-a) / 0.3); text-underline-offset: 3px; }
.hc-top .state { flex: none; min-height: 22px; }
.hc-foot { display: flex; align-items: center; gap: var(--space-8); min-width: 0; padding-top: var(--space-8); border-top: 1px solid var(--line-soft); }
.hc-foot .btn { min-height: var(--control-in); flex: none; }
@media (max-width: 520px) { .hcs { grid-template-columns: minmax(0, 1fr); } }
.rc { padding: var(--space-16); min-width: 0; }
.rc-h { display: flex; align-items: baseline; gap: var(--space-8); margin-bottom: var(--space-8); min-width: 0; }
.rc-h h2 { font: 700 var(--type-18)/1.2 var(--body); letter-spacing: -0.022em; }
.rc-h h3 { font: 700 var(--type-13)/1.3 var(--body); letter-spacing: -0.005em; color: var(--ink); }
.rc-n { display: inline-grid; place-items: center; min-width: 20px; height: 18px; padding: 0 6px; border-radius: var(--corner-pill); background: var(--flag-deep); color: #fff; font: 600 var(--type-11)/1 var(--body); align-self: center; }
.rc-n:empty { display: none; }
.nrows { display: grid; margin: 0 calc(var(--space-8) * -1) calc(var(--space-8) * -1); }
.since { font: 500 var(--type-13)/1.45 var(--body); color: var(--ink-2); margin-bottom: var(--space-8); }
.since b { font-weight: 700; color: var(--ink); }
.time { margin: 0 auto var(--gap-plate); width: calc(100% - 2 * var(--gap-plate)); max-width: calc(var(--frame-max) - 2 * var(--gap-plate)); background: var(--raised); border-radius: var(--corner-20); box-shadow: var(--shadow-card); padding: var(--space-8) var(--space-12) var(--space-8) var(--space-8); display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: var(--space-16); align-items: center; position: relative; z-index: 20; min-width: 0; }
.cl.house-open .time { z-index: 58; }
.time .btn { box-shadow: inset 0 0 0 1px var(--line); }
@media (max-width: 860px) {
  .time { grid-template-columns: minmax(0, 1fr); row-gap: var(--space-4); padding: var(--space-8); }
  .time .date-read { flex: 1 1 auto; min-width: 0; }
}
@media (max-width: 520px) { .date-read { min-width: 0; padding: 0 var(--space-4); } .date-big { font-size: var(--type-18); } }
.scrim { position: fixed; inset: 0; z-index: 50; background: var(--ground); opacity: 0; transition: opacity var(--speed-move) var(--ease); }
.scrim.on { opacity: 1; }
.cl.house-open #others { opacity: 0; pointer-events: none; }
.lrf-card { position: fixed; z-index: 60; top: var(--stage-t, 72px); bottom: calc(var(--time-h, 108px) + var(--gap-plate)); left: max(var(--stage-l, 12px), calc(50vw - var(--frame-max) / 2 + var(--gap-plate))); width: min(var(--stage-w, calc(100vw - 24px)), calc(var(--frame-max) - 2 * var(--gap-plate))); background: var(--raised); border-radius: var(--corner-20); box-shadow: var(--shadow-card); display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; overflow: hidden; }
.lrf-card:focus { outline: none; }
.lrf-card.arrive { animation: hv-in var(--speed-move) var(--ease) both; }
.lrf-card.leaving { animation: hv-out var(--speed-press) var(--ease) forwards; pointer-events: none; }
@keyframes hv-in { from { opacity: 0; transform: translateY(8px); } }
@keyframes hv-out { to { opacity: 0; transform: translateY(4px); } }
.lrf-card.stage { grid-template-columns: minmax(0, 1fr) minmax(0, 3fr); }
.stage-pic { grid-row: 1 / span 3; grid-column: 1; margin: var(--space-8); border-radius: var(--corner-20) var(--corner-12) var(--corner-12) var(--corner-20); background: var(--ground); }
.lrf-card.stage .card-head, .lrf-card.stage .card-scroll { grid-column: 2; }
.lrf-card.stage.arrive { animation: stage-in 700ms var(--ease) both; }
.lrf-card.stage.arrive .card-head, .lrf-card.stage.arrive .card-scroll { animation: panel-in 700ms var(--ease) both; }
.lrf-card.stage.leaving { animation: stage-out 520ms var(--ease) forwards; }
.lrf-card.stage.leaving .card-head, .lrf-card.stage.leaving .card-scroll { animation: panel-out 360ms var(--ease) forwards; }
@media (max-width: 900px) {
  .lrf-card.stage { grid-template-columns: minmax(0, 1fr); grid-template-rows: 168px auto minmax(0, 1fr) auto; }
  .lrf-card.stage .stage-pic { grid-row: 1; grid-column: 1; margin: 6px 6px 0; border-radius: var(--corner-20) var(--corner-20) var(--corner-12) var(--corner-12); }
  .lrf-card.stage .card-head, .lrf-card.stage .card-scroll { grid-column: 1; }
  .lrf-card.stage .card-head { grid-row: 2; } .lrf-card.stage .card-scroll { grid-row: 3; }
}
@media (max-width: 520px) { .lrf-card.stage { grid-template-rows: 132px auto minmax(0, 1fr) auto; } }
@media (prefers-reduced-motion: reduce) { .lrf-card.arrive, .lrf-card.leaving, .lrf-card.stage.arrive, .lrf-card.stage.arrive .card-head, .lrf-card.stage.arrive .card-scroll, .lrf-card.stage.leaving, .lrf-card.stage.leaving .card-head, .lrf-card.stage.leaving .card-scroll { animation: none; } .scrim { transition: none; } }
.card-head { display: flex; align-items: flex-start; gap: var(--space-16); padding: var(--space-16) var(--space-16) var(--space-12) var(--space-24); border-bottom: 1px solid var(--line-soft); min-width: 0; }
.card-title { display: grid; gap: 6px; min-width: 0; flex: 1 1 auto; }
.card-title h2 { font: 700 var(--type-24)/1.15 var(--body); letter-spacing: -0.028em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.card-title p { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-4) var(--space-12); font: 500 var(--type-13)/1.3 var(--body); color: var(--muted); min-width: 0; }
.card-title .state { font-weight: 600; color: var(--ink-2); }
.card-tools { display: flex; align-items: center; gap: var(--space-8); flex: none; }
.card-tools .icon-btn { box-shadow: inset 0 0 0 1px var(--line); }
.card-scroll { min-height: 0; min-width: 0; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; padding: var(--space-16); container: hv / inline-size; }
.hv-grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); align-items: stretch; }
.hv-grid > .blk { display: none; }
.hv-grid[data-tab="now"] > .blk[data-tab="now"] { display: flex; }
.blk { flex-direction: column; min-width: 0; padding: var(--space-16); border-radius: var(--corner-12); background: var(--raised); box-shadow: inset 0 0 0 1px var(--line-soft); }
.blk.w1 { grid-column: span 3; }
.blk.w2 { grid-column: span 6; }
.blk.w3 { grid-column: span 9; }
.blk > h4 { color: var(--ink); text-wrap: balance; }
.blk > h4:empty { display: none; }
@container hv (max-width: 980px) {
  .blk.w1, .blk.w2 { grid-column: span 6; }
  .blk.w3 { grid-column: 1 / -1; }
}
@container hv (max-width: 620px) {
  .blk.w1, .blk.w2, .blk.w3 { grid-column: 1 / -1; }
  .blk { padding: var(--space-12); }
}
@media (max-width: 860px) {
  .card-head { flex-wrap: wrap; padding: var(--space-12) var(--space-12) var(--space-8) var(--space-16); gap: var(--space-8); }
  .card-tools { flex: 1 0 100%; }
  .card-scroll { padding: var(--space-8); }
  .card-title h2 { font-size: var(--type-18); }
  .card-title p > span:last-child:not(.state) { display: none; }
}
@media (pointer: coarse) { .hc-foot .btn { min-height: 36px; } }
@media (max-width: 860px) {
  .card-head { position: relative; } .card-title { padding-right: 44px; }
  .card-tools .hv-close { position: absolute; top: var(--space-8); right: var(--space-8); }
}
.blk > h4 { font: 700 var(--type-18)/1.25 var(--body); letter-spacing: -0.02em; }
.hv-grid { gap: var(--space-16); }
.blk { gap: var(--space-12); }
@media (min-width: 861px) { .blk { padding: var(--space-24); } }
.fs small { font-size: 12px; font-weight: 500; letter-spacing: 0.01em; }
.tiles { align-items: stretch; gap: var(--space-8); }
.wt-day { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.wt-day + .wt-day { padding-left: var(--space-8); border-left: 1px solid var(--line); }
.wt-day-h { display: flex; align-items: baseline; gap: 6px; white-space: nowrap; font: 500 12px/1.2 var(--body); color: var(--muted); padding-left: 2px; min-width: 0; overflow: hidden; }
.wt-day-h b { font-weight: 700; color: var(--ink); }
.wt-day-h .wt-day-n { color: var(--warn); font-weight: 600; }
.wt-day-r { display: flex; gap: 5px; flex: 1 1 auto; min-height: 0; }
.wt-day-r .wt { height: auto; min-height: 60px; }
@media (max-width: 520px) { .wt-day-r .wt { flex: 0 0 72px; min-height: 66px; } }
.tiles *, .tiles *::before, .tiles *::after { animation: none !important; }
.wt-day { flex: 1 0 auto; }
.wt-day-h { position: sticky; left: 0; align-self: flex-start; width: max-content; max-width: 100%; }
.wt-w { right: 4px; letter-spacing: -0.01em; }
@media (max-width: 720px) { .wt-day { flex: 0 0 auto; } .wt-day-h { overflow: visible; max-width: none; } }
.tiles .wt { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 3px; flex: 1 0 56px; min-width: 56px; max-width: 84px; height: auto; min-height: 0; padding: 7px 2px 6px; border: 0; border-radius: 10px; background: var(--raised); box-shadow: inset 0 0 0 1px var(--line); color: var(--ink); text-shadow: none; overflow: hidden; cursor: pointer; transform: none; }
.tiles .wt.nt { background: color-mix(in srgb, var(--ground-deep) 60%, var(--raised)); }
.tiles .wt:hover { transform: none; box-shadow: inset 0 0 0 1px rgb(var(--ink-a) / 0.28); }
.tiles .wt::after { content: none; }
.tiles .wt.on { box-shadow: inset 0 0 0 2px var(--flag); }
.tiles .wt.al:not(.on) { box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--warn) 50%, transparent); }
.tiles .wt.fr:not(.on) { box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--frost) 55%, transparent); }
.tiles .wt-t { position: static; font: 600 11px/1.1 var(--body); color: var(--muted); white-space: nowrap; opacity: 1; text-shadow: none; }
.tiles .wt.now .wt-t { color: var(--ink); font-weight: 700; }
.tiles .wt-i { display: block; height: 22px; }
.tiles .wt-i svg { display: block; }
.tiles .wt-v { position: static; font: 700 17px/1 var(--body); letter-spacing: -0.02em; color: var(--ink); }
.tiles .wt-w { position: static; font: 500 10.5px/1.15 var(--body); color: var(--muted); white-space: nowrap; text-align: center; max-width: 100%; overflow: hidden; opacity: 1; letter-spacing: 0; }
.tiles .wt-w.flag { color: #6e4600; font-weight: 700; }
.tiles .wt.al { background: #fbf3df; }
.tiles .wt.al.nt { background: #f1e7cf; }
.wt-day-r { align-items: stretch; }
@media (max-width: 720px) { .tiles .wt { flex: 0 0 56px; max-width: 56px; } .wt-day-r .wt { min-height: 0; } }
@media (max-width: 1180px) {
  .ov-main { display: contents; }
  .scene-slot { order: -2; } #tNeed { order: -1; } #others { order: 0; }
}
.tiles .wt.al .wt-w.flag, .tiles .wt.fr .wt-w.flag { text-shadow: none; }
.tiles .wt.al .wt-w.flag { color: #6e4600; }
.tiles .wt.fr .wt-w.flag { color: #2f6489; }
@media (max-width: 720px) {
  .time { padding: var(--space-8) var(--space-8) calc(var(--space-8) + env(safe-area-inset-bottom)); row-gap: 6px; }
  .time .t-date { display: flex; align-items: center; gap: var(--space-8); min-height: 0; }
  .time .t-date #sun, .time .t-date #dateSub, .time .t-date #dateWx, .time .t-date #stepB, .time .t-date #stepF { display: none; }
  .time .t-date .date-read { display: flex; align-items: center; min-width: 0; padding: 0; }
  .time .t-date .date-big { font-size: var(--type-15); }
  .time .t-date #nowBtn { margin-left: auto; min-height: 32px; }
  .time.at-now .t-date { display: none; }
  .tiles .wt-day-h { font-size: 12px; }
}
b, strong, .wt-v, .wt-day-h, .date-big, .fs > b, .ni-done summary { font-variant-numeric: tabular-nums; }
.tiles .wt { transition: scale 160ms var(--ease), box-shadow 160ms var(--ease), background 160ms var(--ease); }
.tiles .wt:active { scale: 0.96; }
.hc { transition: box-shadow var(--speed-press) var(--ease), scale 160ms var(--ease); }
.hc:active:not(:has(button:active)) { scale: 0.99; }
.ni-m:active span, .ni-m:active b { opacity: .7; }
.ni-x:active, .ni-c:active { scale: 0.9; }
.pill:active, #needBtn:active, #read:active { scale: 0.96; }
@media (hover: none) { .hc:hover { box-shadow: var(--shadow-card); } .tiles .wt:hover { box-shadow: inset 0 0 0 1px var(--line); } .tiles .wt.al:hover { box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--warn) 50%, transparent); } .ni-x:hover, .ni-c:hover { background: none; } .ni-c:hover svg { stroke-dashoffset: 20; } }
.ni { position: relative; }
.ni-h { position: relative; z-index: 1; background: var(--raised); touch-action: pan-y; user-select: none; -webkit-user-select: none; transition: transform 200ms var(--ease); }
.cl.entering .hcs > .hc, .cl.entering #tNeed, .cl.entering .scene-slot { animation: rise-in 300ms var(--ease) both; }
.cl.entering .hcs > .hc:nth-child(2) { animation-delay: 50ms; }
.cl.entering .hcs > .hc:nth-child(3) { animation-delay: 90ms; }
.cl.entering .hcs > .hc:nth-child(n+4) { animation-delay: 120ms; }
.cl.entering #tNeed { animation-delay: 40ms; }
@keyframes rise-in { from { opacity: 0; translate: 0 8px; } }
@media (max-width: 520px) {
  .sheet { opacity: 1; scale: 1; translate: -50% 100%; transition: translate 220ms var(--ease-drawer); }
  .sheet.on { translate: -50% 0; transition-duration: 500ms; }
  .sheet-head { touch-action: none; cursor: grab; user-select: none; -webkit-user-select: none; }
  .sheet-head::before { content: ""; display: block; width: 36px; height: 5px; border-radius: 3px; background: rgb(var(--ink-a) / 0.18); margin: -12px auto 14px; }
}
@media (prefers-reduced-motion: reduce) {
  .cl.entering .hcs > .hc, .cl.entering #tNeed, .cl.entering .scene-slot { animation: fade-in 200ms ease both; }
  @keyframes fade-in { from { opacity: 0; } }
  .ni-h { transition: none; } .tiles .wt:active, .hc:active { scale: none; }
  .sheet { transition: opacity 200ms ease; translate: -50% 0; opacity: 0; } .sheet.on { opacity: 1; }
}
.hc { gap: var(--space-12); padding: var(--space-24); }
.hc-foot .btn, .hc-foot .sp { display: none; }
.hc-name { font-size: var(--type-18); }
.hc-foot { min-height: 0; }
.hc-foot:not(:has(.hc-review:not([hidden]))) { display: none; }
.hc > .hc-top { order: 1; }
.hc > .hc-foot { order: 6; }
#needs { display: grid; margin: 0 calc(var(--space-8) * -1) calc(var(--space-8) * -1); }
.ni { --c: var(--muted); display: grid; grid-template-rows: auto 0fr; box-shadow: 0 -1px 0 var(--line-soft); transition: grid-template-rows 240ms var(--ease), opacity 240ms var(--ease); overflow: hidden; }
.ni.alert { --c: var(--bad); }
.ni.watch { --c: var(--warn); }
.ni.flag { --c: var(--flag); }
.ni.open { grid-template-rows: auto 1fr; }
.ni-h { display: grid; grid-template-columns: 40px minmax(0, 1fr) 36px; align-items: center; min-height: 48px; }
.ni-c { justify-self: center; width: 24px; height: 24px; border-radius: 50%; border: 2px solid var(--c); background: none; padding: 0; display: grid; place-items: center; cursor: pointer; transition: background 160ms var(--ease), transform 160ms var(--ease); }
.ni-c svg { width: 18px; height: 18px; fill: none; stroke: #fff; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 20; stroke-dashoffset: 20; transition: stroke-dashoffset 260ms var(--ease) 80ms; }
.ni-c:hover { background: color-mix(in srgb, var(--c) 12%, transparent); }
.ni-c:hover svg { stroke: var(--c); stroke-dashoffset: 0; opacity: .5; }
.ni-c:active { transform: scale(.9); }
.ni-m { display: flex; align-items: baseline; gap: 6px; min-width: 0; padding: var(--space-12) 0; border: 0; background: none; text-align: left; cursor: pointer; font: 500 var(--type-15)/1.35 var(--body); color: var(--ink); }
.ni-m b { font-weight: 700; flex: none; }
.ni-m span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; transition: color 200ms var(--ease); }
.ni.open .ni-m span { white-space: normal; }
.ni-chev { flex: none; align-self: center; width: 7px; height: 7px; margin-left: auto; border-right: 1.5px solid var(--muted); border-bottom: 1.5px solid var(--muted); rotate: 45deg; translate: 0 -2px; transition: rotate 200ms var(--ease); }
.ni.open .ni-chev { rotate: 225deg; translate: 0 2px; }
.ni-x { justify-self: center; width: 32px; height: 32px; border: 0; border-radius: 50%; background: none; color: var(--muted); font: 400 20px/1 var(--body); cursor: pointer; opacity: .55; }
.ni-x:hover { opacity: 1; background: var(--tint); color: var(--ink); }
.ni-d { min-height: 0; overflow: hidden; }
.ni-d > div { padding: 0 var(--space-12) var(--space-12) 40px; display: grid; gap: var(--space-8); }
.ni-d p { font: 500 var(--type-13)/1.55 var(--body); color: var(--ink-2); max-width: 64ch; }
.ni-a { display: flex; gap: var(--space-8); flex-wrap: wrap; }
.ni.ticking .ni-c { background: var(--good); border-color: var(--good); transform: scale(1.08); }
.ni.ticking .ni-c svg { stroke: #fff; stroke-dashoffset: 0; opacity: 1; }
.ni.ticking .ni-m span { color: var(--muted); text-decoration: line-through; text-decoration-color: var(--muted); }
.ni.leaving { opacity: 0; grid-template-rows: 0fr 0fr; }
.ni.done .ni-c { background: var(--good); border-color: var(--good); }
.ni.done .ni-c svg { stroke-dashoffset: 0; }
.ni.done .ni-m { cursor: default; color: var(--muted); }
.ni.done .ni-m span { text-decoration: line-through; }
.ni.done .ni-h { min-height: 40px; }
.ni.done .ni-m { padding: var(--space-8) 0; font-size: var(--type-13); }
.ni-clear { padding: var(--space-12) var(--space-12) var(--space-16); font: 500 var(--type-13)/1.4 var(--body); color: var(--good); }
.ni-done { box-shadow: 0 -1px 0 var(--line-soft); }
.ni-done summary { cursor: pointer; list-style: none; padding: var(--space-12); font: 600 var(--type-13)/1.3 var(--body); color: var(--muted); }
.ni-done summary::-webkit-details-marker { display: none; }
.ni-done summary:hover { color: var(--ink); }
@media (prefers-reduced-motion: reduce) { .ni, .ni-c, .ni-c svg, .ni-chev { transition: none; } }
@media (pointer: coarse) { .ni-x { width: 44px; height: 44px; } .ni-h { grid-template-columns: 44px minmax(0, 1fr) 44px; } .ni-d > div { padding-left: 44px; } }
@media (max-width: 720px) {
  .cl.house-open .time, .cl.house-open header.top { visibility: hidden; }
  .lrf-card { top: var(--stage-t, 0) !important; bottom: 0 !important; left: 0 !important; width: 100vw !important; border-radius: 0; z-index: 66; padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom); }
  .lrf-card.stage { grid-template-rows: auto minmax(0, 1fr) auto; }
  .lrf-card.stage .stage-pic { display: none; }
  .lrf-card.stage .card-head { grid-row: 1; } .lrf-card.stage .card-scroll { grid-row: 2; }
  .card-head { padding: var(--space-12) var(--space-12) var(--space-8) var(--space-16); gap: 6px; }
  .card-title { gap: 4px; }
  .card-title h2 { font-size: 21px; letter-spacing: -0.022em; }
  .card-scroll { padding: var(--space-12); }
  .blk { padding: var(--space-16) var(--space-16) var(--space-16); }
  .blk > h4 { font-size: 17px; }
}
.cl { --sv-cold: #2389d0; --sv-cold-d: #2c5f7e; --sv-cold-s: #dff0fb; --sv-heat: #f5a623; --sv-good: #1f9d63; --sv-good-d: #276e44; --sv-good-s: rgb(34 181 115 / 0.16); --sv-warn-s: #fdecc8; --sv-ease: cubic-bezier(0.23, 1, 0.32, 1); }
.svi { display: block; flex: none; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
@keyframes sv-rise { from { opacity: 0; transform: translateY(12px); } }
@keyframes sv-pop { from { transform: scale(0); } }
@keyframes sv-grow { from { transform: scaleY(0); } }
@keyframes sv-growx { from { transform: scaleX(0); } }
@keyframes sv-dash { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
.sv-pop { animation: sv-pop 520ms var(--sv-ease) 260ms both; transform-box: fill-box; transform-origin: center; }
.sv-anim .sv-grow { animation: sv-grow 600ms var(--sv-ease) 200ms both; transform-box: fill-box; transform-origin: bottom; }
.sv-anim .sv-growx { animation: sv-growx 600ms var(--sv-ease) 500ms both; transform-box: fill-box; transform-origin: left; }
.sv-anim .sv-draw { stroke-dasharray: 1; animation: sv-dash 900ms ease-out both; }
.sv-box:not(.sv-anim) .sv-pop { animation: none; }
.svr { display: block; flex: none; overflow: visible; font-family: var(--body); font-variant-numeric: tabular-nums; }
.svr-tr { fill: none; stroke: #e7eae7; stroke-width: 11; stroke-linecap: round; }
.svr-z { fill: none; stroke: var(--sv-good); stroke-width: 11; opacity: 0.92; }
.svr-zl { font-size: 10.5px; font-weight: 600; fill: var(--muted); }
.svr-kg { transform-origin: 85px 78px; transition: transform 520ms var(--sv-ease); }
.svr-k { fill: #fff; stroke: var(--ink); stroke-width: 4; transition: stroke 200ms ease; }
.svr-n { font-size: 34px; font-weight: 700; fill: var(--ink); letter-spacing: -1px; }
.svr-n.long { font-size: 26px; }
.svr-n.na { fill: var(--muted); }
.ov.sv1 { grid-template-columns: minmax(0, 1fr); }
.ov.sv1 .scene-slot { order: -2; }
.cl.sv .scene-slot:has(> .scene.open), .cl.sv .scene-slot:has(> .scene.flying) { pointer-events: none; }
.cl.sv .scene-slot > .scene { pointer-events: auto; }
.ov.sv1 .sv-row2 { order: -1; }
.sv-row2 { display: flex; flex-wrap: wrap; align-items: flex-start; gap: var(--gap-plate); min-width: 0; transition: opacity var(--speed-press) var(--ease); }
.sv-row2 > #tNeed { flex: 3 1 420px; min-width: 0; }
.sv-row2 > .sv-wx { flex: 2 1 340px; min-width: 0; padding: var(--space-12); display: flex; flex-direction: column; gap: var(--space-8); }
.cl.house-open .sv-row2 { opacity: 0; pointer-events: none; }
.sv-wxg { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-8); }
.sv-wxt { display: flex; align-items: center; gap: var(--space-12); padding: var(--space-12) 14px; border-radius: 16px; background: var(--ground); min-width: 0; }
.sv-wxt.warn { background: var(--sv-warn-s); }
.sv-wxi { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 50%; background: #f9d77a; color: var(--ink); }
.sv-wxi.dark { background: #2b3a67; color: #fff; }
.sv-wxi.warn { background: var(--sv-heat); }
.sv-wxt > div { min-width: 0; }
.sv-wxt small { display: block; font: 600 var(--type-13)/1.3 var(--body); color: var(--ink-2); }
.sv-wxt b { display: block; font: 700 20px/1.2 var(--body); letter-spacing: -0.02em; }
.sv-wxt span:not(.sv-wxi) { display: block; font: 500 var(--type-13)/1.3 var(--body); color: var(--ink-2); }
.sv-wxt.warn small, .sv-wxt.warn b, .sv-wxt.warn span:not(.sv-wxi) { color: var(--warn); }
.sv-wxm { display: flex; align-items: center; justify-content: space-between; width: 100%; min-height: 44px; padding: 0 var(--space-4); border: 0; border-radius: var(--corner-8); background: none; color: var(--ink); font: 600 var(--type-15)/1 var(--body); }
.sv-wxm:hover { background: var(--tint); }
@media (max-width: 520px) { .sv-wxt { flex-direction: column; align-items: flex-start; gap: 6px; padding: 10px 12px; } .sv-wxi { width: 32px; height: 32px; } .sv-wxi .svi { width: 18px; height: 18px; } }
.svc > .svc-row { order: 2; }
.svc > .sv-chips { order: 2; }
.svc > .svc-spark { order: 3; }
.svc > .svc-cap { order: 3; }
.svc > .svc-line { order: 4; }
.svc-row { display: flex; align-items: center; gap: 10px; min-width: 0; }
.svc-tx { display: grid; gap: 4px; min-width: 0; }
.svc-v, .svg-v { color: var(--good); }
.svc-v { font: 700 17px/1.25 var(--body); }
.svc-v.cold, .svg-v.cold { color: var(--sv-cold-d); }
.svc-v.warm, .svg-v.warm { color: var(--warn); }
.svc-v.bad, .svg-v.bad { color: var(--flag-deep); }
.svc-v.na, .svc-v.old, .svg-v.na { color: var(--ink-2); }
.svc-hl { font: 500 var(--type-15)/1.3 var(--body); color: var(--ink-2); }
.svc-hl b { font-weight: 700; color: var(--ink); }
.svc-rh { display: flex; align-items: center; gap: 6px; font: 500 var(--type-15)/1.3 var(--body); color: var(--ink-2); }
.svc-rh .svi { color: var(--sv-cold-d); }
.sv-chips { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; transition: opacity 200ms ease; }
.sv-chips.est .sv-chip:not(.note) { opacity: 0.6; }
.sv-chip.note { padding: 0 10px; background: none; box-shadow: inset 0 0 0 1px var(--line); color: var(--ink-2); font-weight: 500; }
.sv-chip { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px 0 8px; border-radius: var(--corner-pill); background: rgb(var(--ink-a) / 0.05); color: var(--ink-2); font: 600 var(--type-13)/1 var(--body); white-space: nowrap; }
.sv-chip.on.air { background: var(--sv-cold-s); color: var(--sv-cold-d); }
.sv-chip.on.heat { background: var(--sv-heat); color: var(--ink); }
.sv-chip.on.bad { background: var(--flag-soft); color: var(--flag-deep); }
.svc-spark { height: 64px; min-width: 0; }
.svc-cap { display: flex; justify-content: space-between; margin-top: -8px; font: 500 var(--type-11)/1.2 var(--body); color: var(--muted); }
.svc-line { font: 500 var(--type-15)/1.4 var(--body); color: var(--ink); text-wrap: pretty; }
.svc.sv-old .svr { opacity: 0.45; }
.svc .hc-foot { border-top: 0; padding-top: 0; gap: 6px; }
.svc-todo, .sv-count { display: inline-flex; align-items: center; gap: 6px; min-height: 26px; padding: 0 10px; border-radius: var(--corner-pill); background: var(--flag-soft); color: var(--flag-deep); font: 600 var(--type-13)/1 var(--body); white-space: nowrap; }
.cl.sv .ni.ticking .ni-c, .cl.sv .ni.done .ni-c { background: var(--sv-good); border-color: var(--sv-good); }
.svh .hv-grid > .svb-hero { order: -9; grid-column: 1 / -1; }
.svh .hv-grid > .svb-chart { order: -6; grid-column: span 8; }
.svh .hv-grid > .svb-set { order: -5; grid-column: span 4; }
.svh .hv-grid > .svb-gas, .svh .hv-grid > .svb-ton, .svh .hv-grid > .svb-todo { order: -4; grid-column: span 4; }
.svb { animation: sv-rise 480ms var(--sv-ease) both; animation-delay: calc(var(--i, 0) * 60ms); }
.svb-h { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--space-8); min-width: 0; }
.svb-h h4 { font: 700 var(--type-18)/1.25 var(--body); letter-spacing: -0.02em; }
.svb-when { font: 500 var(--type-13)/1 var(--body); color: var(--muted); }
.svh-main { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-16) var(--space-32); min-width: 0; }
.svh-l { flex: 1 1 300px; min-width: 0; }
.svh-cap { display: block; font: 600 var(--type-13)/1.3 var(--body); color: var(--ink-2); }
.svh-big { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 14px; }
.svh-n { font: 700 76px/1 var(--body); letter-spacing: -0.04em; color: var(--ink); transition: color 200ms ease; }
.svh-n.old { color: var(--ink-2); }
.sv-vchip { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px; border-radius: var(--corner-pill); background: var(--sv-good-s); color: var(--sv-good-d); font: 600 var(--type-13)/1 var(--body); white-space: nowrap; }
.sv-vchip i { width: 8px; height: 8px; border-radius: 50%; background: var(--sv-good); }
.sv-vchip.cold { background: var(--sv-cold-s); color: var(--sv-cold-d); }
.sv-vchip.cold i { background: var(--sv-cold); }
.sv-vchip.warm { background: var(--sv-warn-s); color: var(--warn); }
.sv-vchip.warm i { background: var(--sv-heat); }
.sv-vchip.bad { background: var(--flag-soft); color: var(--flag-deep); }
.sv-vchip.bad i { background: var(--flag); }
.sv-vchip.na { background: var(--tint); color: var(--ink-2); }
.sv-vchip.na i { background: var(--muted); }
.svh-say { margin-top: 10px; font: 500 17px/1.35 var(--body); max-width: 30em; text-wrap: pretty; }
.svh-sub { margin-top: 4px; font: 500 var(--type-13)/1.45 var(--body); color: var(--muted); max-width: 46em; text-wrap: pretty; }
.svh-stats { display: flex; flex-wrap: wrap; gap: 4px 18px; margin-top: 10px; font: 500 var(--type-15)/1.4 var(--body); color: var(--ink-2); }
.svh-stats b { font-weight: 700; color: var(--ink); }
.svh-stats .ph { display: none; }
.svh-rings { display: flex; flex-wrap: wrap; gap: 4px; }
.svg-b { display: flex; flex-direction: column; align-items: center; gap: 2px; width: 160px; }
.svg-t { font: 600 var(--type-13)/1.3 var(--body); color: var(--ink-2); }
.svg-v { font: 700 var(--type-15)/1.3 var(--body); margin-top: -6px; }
.svg-s { font: 500 var(--type-13)/1.3 var(--body); color: var(--muted); text-align: center; min-height: 1.3em; }
.svh-tcap { font: 600 var(--type-13)/1.4 var(--body); color: var(--warn); }
.svh-tiles { display: flex; flex-wrap: wrap; gap: var(--space-8); }
.svh-tiles.dim .sv-eqi { opacity: 0.5; }
.svh-tiles.dim .sv-eq b { color: var(--ink-2); }
.svg-b.old .svr { opacity: 0.45; }
.sv-eq { flex: 1 1 180px; display: flex; align-items: center; gap: var(--space-12); padding: var(--space-12) 14px; border-radius: var(--corner-12); background: var(--ground); min-width: 0; }
.sv-eqi { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 50%; background: rgb(var(--ink-a) / 0.07); color: var(--muted); transition: background 200ms ease, color 200ms ease; }
.sv-eq.on.heat .sv-eqi { background: var(--sv-heat); color: var(--ink); }
.sv-eq.on.air .sv-eqi { background: var(--sv-cold); color: #fff; }
.sv-eq.on.bad .sv-eqi { background: var(--flag); color: #fff; }
.sv-eq small { display: block; font: 600 var(--type-13)/1.3 var(--body); color: var(--ink-2); }
.sv-eq b { display: block; font: 700 var(--type-15)/1.3 var(--body); color: var(--ink-2); }
.sv-eq.on b { color: var(--ink); }
.sv-leg { display: flex; flex-wrap: wrap; gap: 4px 16px; font: 500 var(--type-13)/1.3 var(--body); color: var(--ink-2); }
.sv-leg span { display: inline-flex; align-items: center; gap: 6px; }
.sv-leg i.l { width: 16px; height: 3px; border-radius: 2px; background: var(--ink); }
.sv-leg i.l.o { background: #868f8a; }
.sv-leg i.z { width: 12px; height: 12px; border-radius: 3px; background: rgb(34 181 115 / 0.3); }
.sv-box { min-width: 0; }
.sv-halo { paint-order: stroke; stroke: rgb(255 255 255 / 0.85); stroke-width: 3px; stroke-linejoin: round; }
.sv-ch { display: block; max-width: 100%; font-family: var(--body); font-variant-numeric: tabular-nums; }
.sv-minis { display: flex; flex-wrap: wrap; gap: var(--space-12); }
.sv-mini { flex: 1 1 260px; min-width: 0; padding: 14px 14px 8px; border-radius: 16px; background: var(--ground); }
.sv-mini-h { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-8); margin-bottom: 6px; }
.sv-mini-h b { font: 700 var(--type-15)/1.3 var(--body); }
.sv-mini-h span { font: 500 var(--type-13)/1.3 var(--body); color: var(--ink-2); }
.sv-none { padding: var(--space-24) var(--space-8); font: 500 var(--type-13)/1.45 var(--body); color: var(--muted); text-align: center; }
.svb-set { container: svset / inline-size; }
.sv-stp { display: flex; align-items: center; justify-content: space-between; gap: var(--space-12); padding: var(--space-12) 14px; border-radius: 16px; background: var(--ground); }
.sv-stp-l { display: flex; align-items: center; gap: var(--space-12); min-width: 0; color: var(--ink-2); }
.sv-stp-l b { display: block; font: 700 var(--type-15)/1.3 var(--body); color: var(--ink); }
.sv-stp-l span { display: block; font: 500 var(--type-13)/1.3 var(--body); color: var(--muted); }
.sv-stp-v { min-width: 78px; text-align: center; font: 700 var(--type-32)/1 var(--body); letter-spacing: -0.03em; transition: color 200ms ease; }
.sv-set-n { font: 500 var(--type-13)/1.45 var(--body); color: var(--muted); }
.svgas-r { display: flex; align-items: baseline; gap: 10px; }
.svgas-r b { font: 700 var(--type-32)/1.1 var(--body); letter-spacing: -0.03em; }
.svgas-r span { font: 500 var(--type-15)/1.3 var(--body); color: var(--ink-2); }
.svgas-f { font: 500 var(--type-13)/1.4 var(--body); color: var(--ink-2); }
.svgas-f b { color: var(--ink); font-weight: 700; }
.svt-r { display: flex; align-items: center; gap: 14px; }
.svt-r .sv-wxi { width: 52px; height: 52px; }
.svt-big { display: block; font: 700 var(--type-32)/1.1 var(--body); letter-spacing: -0.03em; }
.svt-cap { display: block; font: 500 var(--type-13)/1.3 var(--body); color: var(--ink-2); }
.svt-say { font: 600 17px/1.3 var(--body); }
.svt-wx { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 10px 12px; border: 0; border-radius: var(--corner-12); background: var(--sv-warn-s); color: var(--warn); font: 600 var(--type-13)/1.35 var(--body); text-align: left; }
.sv-td { display: flex; align-items: flex-start; gap: var(--space-12); max-height: 260px; padding: var(--space-12) 0; border-top: 1px solid var(--line-soft); overflow: hidden; transition: max-height 420ms var(--sv-ease), opacity 260ms ease, padding 420ms var(--sv-ease); }
.sv-td.folding { max-height: 0; opacity: 0; padding-top: 0; padding-bottom: 0; }
.sv-tick { position: relative; flex: none; display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; margin-top: 1px; padding: 0; border: 2.5px solid var(--flag); border-radius: 50%; background: transparent; transition: background 220ms ease, border-color 220ms ease, transform 140ms var(--sv-ease); }
.sv-tick::after { content: ""; position: absolute; inset: -9px; }
.sv-tick:active { transform: scale(0.9); }
.sv-tick svg { fill: none; stroke: #fff; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
.sv-tick svg { width: 18px; height: 18px; stroke-dasharray: 24; stroke-dashoffset: 24; transition: stroke-dashoffset 280ms ease 100ms; }
.sv-td.ticked .sv-tick { background: var(--sv-good); border-color: var(--sv-good); }
.sv-td.ticked .sv-tick svg { stroke-dashoffset: 0; }
.sv-td-m { min-width: 0; }
.sv-td-m b { display: block; font: 700 var(--type-15)/1.35 var(--body); transition: color 220ms ease; }
.sv-td-m p { font: 500 var(--type-13)/1.45 var(--body); color: var(--muted); }
.sv-td.ticked .sv-td-m b { text-decoration: line-through; color: var(--muted); }
.sv-clear { padding-top: var(--space-8); font: 600 var(--type-15)/1.4 var(--body); color: var(--good); }
@container hv (max-width: 900px) { .svh .hv-grid > .svb { grid-column: 1 / -1; } }
@container hv (max-width: 560px) {
  .svh-main { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0 var(--space-8); }
  .svh-l { display: contents; }
  .svh-cap { grid-column: 1; grid-row: 1; align-self: end; } .svh-big { grid-column: 1; grid-row: 2; align-self: start; } .svh-rings { grid-column: 2; grid-row: 1 / span 2; }
  .svh-say, .svh-sub, .svh-stats { grid-column: 1 / -1; }
  .svh-n { font-size: 64px; } .svh-say { font-size: var(--type-15); }
  .svh-rings .svg-b:nth-child(n + 2), .svh-rings .svg-t, .svh-rings .svg-v, .svh-rings .svg-s { display: none; }
  .svh-rings .svg-b { width: auto; } .svh-rings .svr { width: 132px; height: auto; }
  .svh-stats { font-size: var(--type-13); gap: 4px 14px; } .svh-stats .ph { display: inline; }
  .sv-eq { flex: 1 1 140px; padding: 10px 12px; } .sv-eqi { width: 32px; height: 32px; } .sv-eqi .svi { width: 18px; height: 18px; }
  .sv-stp-v { min-width: 64px; font-size: var(--type-24); } .sv-stp-l span { display: none; } .sv-leg { display: none; }
}
@container svset (max-width: 390px) { .sv-stp-l span { display: none; } .sv-stp-l > .svi { display: none; } .sv-stp-v { min-width: 64px; font-size: var(--type-24); } .sv-stp { padding: 10px 12px; } }
@media (prefers-reduced-motion: reduce) {
  .svb, .sv-pop, .sv-anim .sv-grow, .sv-anim .sv-growx, .sv-anim .sv-draw { animation: none; }
  .svr-kg, .sv-td, .sv-tick, .sv-tick svg { transition: none; }
}
.scene.fs > canvas { display: none; }
.fs-stage { position: absolute; inset: 0; z-index: 0; isolation: isolate; overflow: hidden; border-radius: inherit; touch-action: pan-y; cursor: grab; -webkit-user-select: none; user-select: none; background: #dfe7ea; --soft: cubic-bezier(0.4, 0, 0.2, 1); }
.scene.hovering .fs-stage { cursor: pointer; }
.scene.swiping .fs-stage { cursor: grabbing; }
.fs-stage svg { display: block; }
.fs-sky { position: absolute; left: 0; right: 0; top: 0; overflow: hidden; }
.fs-field { position: absolute; left: 0; right: 0; bottom: 0; }
.fs-stars, .fs-tw, .fs-cl { position: absolute; left: 0; top: 0; pointer-events: none; }
.fs-stars { will-change: opacity; }
.fs-tw i { position: absolute; width: 3px; height: 3px; margin: -1.5px; border-radius: 50%; background: #fff; will-change: opacity; animation: fs-twinkle 5s ease-in-out infinite alternate; }
.fs-orb { position: absolute; left: 0; top: 0; width: 0; height: 0; pointer-events: none; will-change: transform, opacity; }
.fs-sun i { position: absolute; left: -130px; top: -130px; width: 260px; height: 260px; border-radius: 50%; }
.fs-sun b { position: absolute; left: -12px; top: -12px; width: 24px; height: 24px; border-radius: 50%; }
.fs-moon i { position: absolute; left: -70px; top: -70px; width: 140px; height: 140px; border-radius: 50%; background: radial-gradient(closest-side, rgb(214 226 245 / 0.34), rgb(214 226 245 / 0.1) 42%, rgb(214 226 245 / 0) 100%); }
.fs-moon svg { position: absolute; left: -15px; top: -15px; }
.fs-trw { position: absolute; left: 0; top: 0; height: 0; pointer-events: none; will-change: transform; }
.fs-trw svg { position: absolute; left: 0; bottom: -1px; }
.fs-clw { position: absolute; left: 0; top: 0; transform-origin: 0 0; pointer-events: none; }
.fs-cl { will-change: transform; animation: fs-drift 620s steps(7440) infinite; }
.fs-cl canvas { position: absolute; left: 0; top: 0; will-change: opacity; }
.fs-stage.windy .fs-cl { animation-duration: 240s; animation-timing-function: steps(5760); }
.fs-glints { position: absolute; left: 0; right: 0; bottom: 0; pointer-events: none; will-change: opacity; transition: opacity 900ms linear; }
.fs-glints i { position: absolute; width: 5px; height: 5px; margin: -2.5px; background: radial-gradient(closest-side, #fff, rgb(255 255 255 / 0.5) 40%, rgb(255 255 255 / 0)); will-change: opacity; animation: fs-twinkle 3.2s ease-in-out infinite alternate; }
.fs-pre { position: absolute; inset: 0; overflow: hidden; pointer-events: none; opacity: 0; transition: opacity 1400ms linear, transform 1400ms var(--soft); z-index: 30; }
.fs-pre.on { opacity: 1; }
.fs-pre b { position: absolute; left: -200px; right: -200px; top: -320px; bottom: 0; display: none; will-change: transform; }
.fs-pre i { position: absolute; inset: 0; background-repeat: repeat; background-size: 320px 320px; will-change: transform; }
.fs-pre.snow b, .fs-pre.rain b:nth-child(-n+2) { display: block; }
.fs-pre.snow b { animation: fs-sway-x 9s ease-in-out infinite alternate; }
.fs-pre.snow b:nth-child(2) { animation-duration: 12s; animation-delay: -5s; }
.fs-pre.snow b:nth-child(3) { animation-duration: 7s; animation-delay: -2s; }
.fs-pre.snow b:nth-child(1) i { animation: fs-fall 14s linear infinite; }
.fs-pre.snow b:nth-child(2) i { animation: fs-fall 8.5s linear infinite; }
.fs-pre.snow b:nth-child(3) i { animation: fs-fall 5.4s linear infinite; }
.fs-stage.windy .fs-pre.snow { transform: skewX(-20deg); }
.fs-pre.rain { transform: skewX(-8deg); }
.fs-stage.windy .fs-pre.rain { transform: skewX(-21deg); }
.fs-pre.rain b:nth-child(1) i { animation: fs-fall 0.66s linear infinite; }
.fs-pre.rain b:nth-child(2) i { animation: fs-fall 0.46s linear infinite; }
.fs-h { position: absolute; left: 0; top: 0; width: 0; height: 0; transform-origin: 0 0; will-change: transform, opacity; }
.fs-h svg { position: absolute; pointer-events: none; }
.fs-up { position: absolute; left: 0; top: 0; width: 0; height: 0; will-change: transform, opacity; }
.fs-h path, .fs-h line, .fs-h rect, .fs-h circle, .fs-h ellipse, .fs-h polyline { stroke-linejoin: round; stroke-linecap: round; }
.fs-h .ns { vector-effect: non-scaling-stroke; fill: none; }
.fs-h .w1 { stroke-width: var(--w1, 1px); }
.fs-h .w2 { stroke-width: var(--w2, 1.4px); }
.fs-h .w3 { stroke-width: var(--w3, 2px); }
.fs-skin, .fs-vent { opacity: var(--skin, 1); transition: opacity 800ms var(--soft); }
.fs-h.cut .fs-skin, .fs-h.cut .fs-vent { opacity: var(--cut, 0.18); }
.fs-line { opacity: 0; transition: opacity 240ms ease; }
.fs-h.hov .fs-line { opacity: 0.85; }
.fs-line .hit { pointer-events: all; fill: #000; fill-opacity: 0; stroke: none; }
.fs-sl { transition: transform 800ms var(--soft); }
.fs-h.cool .fs-sl { transform: scaleY(0.24); }
.fs-dyn, .fs-fanw { position: absolute; left: 0; top: 0; width: 0; height: 0; pointer-events: none; transform-origin: 0 0; }
.fs-rot { position: absolute; transform-origin: 50% 50%; }
.fs-h.cool .fs-fo .fs-rot, .fs-h.cool.cut .fs-fi .fs-rot { animation: fs-spin 2s linear infinite; will-change: transform; }
.fs-h.cool.cut .fs-fi .fs-rot.q { animation-duration: 1s; }
.fs-halo, .fs-puff, .fs-mistb { position: absolute; opacity: 0; transition: opacity 1800ms ease; }
.fs-halo i, .fs-puff i, .fs-mistb i { position: absolute; inset: 0; border-radius: 50%; }
.fs-halo i { background: radial-gradient(closest-side, rgb(255 160 72 / 0.9), rgb(255 160 72 / 0.34) 45%, rgb(255 160 72 / 0)); opacity: var(--halo, 0.5); }
.fs-puff i { background: radial-gradient(closest-side, rgb(255 255 255 / 0.55), rgb(255 255 255 / 0.2) 55%, rgb(255 255 255 / 0)); opacity: 0; }
.fs-mistb i { background: radial-gradient(closest-side, rgb(246 249 248 / 0.5), rgb(246 249 248 / 0.2) 60%, rgb(246 249 248 / 0)); }
.fs-h.h0 .k0, .fs-h.h1 .k1, .fs-h.h2 .k2, .fs-h.mist .fs-mistb { opacity: 1; }
.fs-h.h0 .fs-halo.k0 i, .fs-h.h1 .fs-halo.k1 i, .fs-h.h2 .fs-halo.k2 i { animation: fs-breathe 4.4s ease-in-out infinite alternate; will-change: opacity; }
.fs-h.h0 .fs-puff.k0 i, .fs-h.h1 .fs-puff.k1 i, .fs-h.h2 .fs-puff.k2 i { animation: fs-puff 6s cubic-bezier(0.25, 0.5, 0.45, 1) infinite; will-change: transform, opacity; }
.fs-puff i:nth-child(2) { animation-delay: -2s !important; }
.fs-puff i:nth-child(3) { animation-delay: -4s !important; }
.fs-h.mist .fs-mistb i { animation: fs-mist 12s ease-in-out infinite alternate; will-change: transform; }
.fs-mistb.m1 i { animation-duration: 16s !important; animation-delay: -6s !important; }
.fs-mistb.m2 i { animation-duration: 14s !important; animation-delay: -9s !important; }
.fs-h.fs-enter .fs-g { animation: fs-in 800ms ease-out both; animation-delay: calc(var(--i) * 130ms); }
.fs-h.fs-enter .fs-up { animation: fs-in-up 1000ms cubic-bezier(0.16, 0.8, 0.24, 1) both; animation-delay: calc(var(--i) * 130ms + 90ms); }
.scene.fs-entering .lab { opacity: 0; }
.scene.fs.open .scene-cap { text-shadow: 0 1px 3px rgb(0 0 0 / 0.45); }
@keyframes fs-in { from { opacity: 0; } }
@keyframes fs-in-up { from { opacity: 0; transform: translate3d(0, 7px, 0); } }
@keyframes fs-twinkle { from { opacity: 0.25; } to { opacity: 1; } }
@keyframes fs-drift { to { transform: translate3d(-1680px, 0, 0); } }
@keyframes fs-sway-x { from { transform: translate3d(-16px, 0, 0); } to { transform: translate3d(16px, 0, 0); } }
@keyframes fs-fall { to { transform: translate3d(0, 320px, 0); } }
@keyframes fs-spin { to { transform: rotate(360deg); } }
@keyframes fs-breathe { from { opacity: calc(var(--halo, 0.5) * 0.74); } to { opacity: var(--halo, 0.5); } }
@keyframes fs-puff { 0% { opacity: 0; transform: translate3d(0, 0, 0) scale(0.45); } 16% { opacity: 0.8; } 100% { opacity: 0; transform: translate3d(40%, -430%, 0) scale(1.9); } }
@keyframes fs-mist { from { transform: translate3d(-7%, 0, 0); } to { transform: translate3d(8%, -3%, 0); } }
@media (prefers-reduced-motion: reduce) {
  .fs-stage *, .fs-stage *::before { animation: none !important; transition: none !important; }
}
/* the page in the planner: it fills the planner's stage, under the planner's own header, and is its own layer there */
:host { display: block; height: 100%; }
.cl { position: relative; isolation: isolate; container: cl / inline-size; }
.cl .scrim { position: absolute; }
.cl .top { gap: var(--space-12); }
.cl .top .views { position: relative; left: auto; translate: none; }
.cl-note { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-12); max-width: 720px; margin: 0 auto var(--space-12); padding: var(--space-12) var(--space-16); border-radius: var(--corner-12); background: var(--raised); box-shadow: var(--shadow-card); font: 500 var(--type-15)/1.4 var(--body); }
.cl-note > span { flex: 1 1 260px; }
.cl .pill-btn svg { margin-left: 2px; }
.sv-sets { display: grid; gap: var(--space-8); }
.sv-leg i.l.s { height: 2px; background: var(--sv-good); }
.svc .hc-foot { justify-content: flex-end; }
.svc-todo[hidden], .cl [hidden] { display: none !important; }
dialog.sheet { margin: 0; border: 0; padding: 0; color: var(--ink); }
dialog.sheet::backdrop { background: rgb(19 36 28 / 0.28); }
.ni-m:disabled { cursor: default; color: inherit; }
.svh .hv-grid > .svb-chart { grid-row: span 2; }
.svh .hv-grid > .svb-todo { order: -5; }
.svh .hv-grid > .svb-gas, .svh .hv-grid > .svb-ton { grid-column: span 6; }
@container hv (max-width: 900px) { .svh .hv-grid > .svb { grid-column: 1 / -1; grid-row: auto; } .svh .hv-grid > .svb-todo { order: -4; } }
@media (max-width: 520px) { .cl .top #back { padding: 0 var(--space-8); } .cl .top-actions { margin-left: auto; } }
`;
})(typeof window !== 'undefined' ? window : globalThis);
