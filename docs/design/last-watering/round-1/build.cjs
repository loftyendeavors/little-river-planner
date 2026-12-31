/* Puts the planner's own styles, letters and parts and page.js into one file that opens by itself: node build.cjs */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '../../../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const font = fs.readFileSync(path.join(root, 'fonts/instrument-sans-latin-standard-normal.woff2')).toString('base64');
const css = [`@font-face{font-family:"Instrument Sans";font-weight:400 700;font-stretch:75% 100%;src:url(data:font/woff2;base64,${font}) format("woff2")}`, ...['app', 'parts', 'page-water', 'page-waterweek'].map(f => read(`css/${f}.css`))].join('\n');
const own = `html,body{height:auto;overflow:auto;margin:0;background:#dbe8e0}
#all{display:flex;flex-wrap:wrap;gap:24px;justify-content:center;align-items:flex-start;padding:24px}
#all>.np-card{width:480px;max-width:100%;box-sizing:border-box}
.np-ww-panel .lw-next{padding-top:var(--np-space-12);border-top:1px solid var(--np-line)}
[hidden]{display:none!important}
.np-ww-legend.lw-legend{margin:var(--np-space-4) 0 0}.lw-legend i[data-shade=meter]{background:var(--np-hill-water)}.lw-legend i[data-shade=forecast]{background:var(--np-foot-more)}
.lw-next :is(b,small){display:block}
@media(max-width:700px){#all{padding:16px 12px}#all>.np-card{width:100%;padding:16px}}`;
const js = ['js/ui.js', 'js/parts.js', 'js/thumbs.js', 'js/landchart.js'].map(read).concat(fs.readFileSync(path.join(__dirname, 'page.js'), 'utf8'));
fs.writeFileSync(path.join(__dirname, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Last watering</title><style>${css}\n${own}</style><body class="np np-water"><main id="all"></main>${js.map(j => `<script>${j.replace(/<\/script/g, '<\\/script')}</script>`).join('')}</body></html>`);
