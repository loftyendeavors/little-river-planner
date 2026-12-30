/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The planner owns every operation. A language model can suggest a
   category, never supply a record ID, quantity, target date or confirmation. */
window.LRFRiverActions = (() => {
  'use strict';
  const A = LRFApp,
    E = LRFEngine,
    W = LRFWeek,
    S = LRFSeedLib,
    UI = LRFUI;
  const norm = x =>
    String(x ?? '')
      .toLowerCase()
      .replace(/[’']/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  function farm(app = A, root = window) {
    if (!app?.state.ready || app.state.unreadable) throw Error('Wait for the planner to finish opening.');
    const eng = app.seenEngine();
    const plan = eng.plan;
    const E = root.LRFEngine;
    const iso = d => (E.validDate(d) ? E.d2s(d) : null);
    const day = iso(app.state.date);
    const date = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(E.s2d(s)) === s;
    const add = (s, n) => iso(E.addDays(E.s2d(s), n));
    const beds = plan.beds.filter(b => b.active !== false && eng.isSoilBed(b) && eng.gardenOf(b) && eng.gardenOf(b).active !== false);
    const visible = key => {
      const tab = document.querySelector('[data-view-btn="' + key + '"]');
      return !!tab && !tab.hidden;
    };
    const pages = Array.from(document.querySelectorAll('.np-words [data-view-btn]'))
      .filter(t => !t.hidden)
      .map(t => ({ id: t.dataset.viewBtn, name: t.textContent.trim() }));
    const here = id => beds.find(b => b.id === id);
    const loc = b => eng.gardenOf(b).name + ' bed ' + b.bed;
    function resolve(q, id) {
      const r = root.LRFRiverWalk.resolve(q, eng, id, app.state.date);
      return r && r.id && here(r.id) ? r : { message: r?.message || 'Which garden and bed do you mean?' };
    }
    const book = () => app.state.plan.lrfNext?.waterFeed || {};
    const records = () =>
      root.LRFWalkLog.tasks(book())
        .filter(t => here(t.bedId) && !t.done)
        .map(t => ({ location: loc(here(t.bedId)), date: t.created, text: t.text, due: t.due }));
    function draft(id, text, due, version) {
      const b = here(id);
      if (!visible('map') || !b || !text?.trim() || text.length > 420 || (due && !date(due)))
        throw Error('Check the bed, note and date before adding it.');
      return {
        id: crypto.randomUUID(),
        bedId: id,
        location: loc(b),
        date: app.today(),
        gardenId: b.gardenId,
        text: text.trim(),
        due: due || null,
        version,
      };
    }
    function confirm(d) {
      if (!d || d.version !== app.state.plan || !here(d.bedId) || d.date !== app.today() || book().tasks?.[d.id]) return false;
      const { id, bedId, date, gardenId, text, due } = d;
      const next = root.LRFWalkLog.task(book(), { id, bedId, date, gardenId, text, due, at: new Date().toISOString() });
      if (!app.saveWaterFeed(next, 'Scout · ' + d.location)) return false;
      return book().tasks?.[id]?.body?.text === text;
    }

    const bed = id => ({ location: loc(here(id)) });
    return {
      here,
      resolve,
      bed,
      pages,
      day,
      add,
      date,
      draft,
      confirm,
      records,
      plan,
      gardens: [...new Set(beds.map(b => eng.gardenOf(b).name))],
    };
  }
  const dateLabel = d => E.s2d(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const includes = (s, word) => !!word && (' ' + s + ' ').includes(' ' + norm(word) + ' ');
  const action = (heading, rows, apply, verify, page, extra = {}) => ({ heading, rows, apply, verify, page, ...extra });
  const held = why => ({ heading: 'Nothing changed', hint: why });
  // Two choices that read the same cannot be told apart, so neither is offered.
  const ask = (heading, choices = [], hint = '', slot = '') =>
    new Set(choices.map(c => c.label + '|' + (c.detail || ''))).size < choices.length
      ? held('Two records look the same here. Use the planner’s own form for this one.')
      : { heading, choices, hint, slot };
  const options = (list, key, label, detail) => list.map(x => ({ label: label(x), detail: detail(x), field: key, value: x }));
  // When a planting is in the ground and how long it is: what tells two plantings of one variety in one bed apart.
  const planted = r => 'planted ' + dateLabel(E.d2s(r.field)) + (r.len && !r.tw ? ' · ' + r.len + ' ft' : '');
  const units = {
    lbs: 'lb',
    lb: 'lb',
    pounds: 'lb',
    pound: 'lb',
    bunch: 'bunch',
    bunches: 'bunch',
    bu: 'bunch',
    pints: 'pint',
    pint: 'pint',
    each: 'each',
    heads: 'each',
    head: 'each',
    stems: 'stem',
    stem: 'stem',
    grams: 'g',
    gram: 'g',
    g: 'g',
    seeds: 'seeds',
    seed: 'seeds',
    clamshells: 'clamshell',
    clamshell: 'clamshell',
    quarts: 'quart',
    quart: 'quart',
  };
  const numberWords = {
    zero: 0,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    seventy: 70,
    eighty: 80,
    ninety: 90,
  };
  const spelled = new RegExp('\\b(' + Object.keys(numberWords).join('|') + ')\\b', 'g');
  // The names the plan knows, longest first, so that "Shade House" is not also "House" and a number in a variety's name is not
  // an amount. A crop answers to its plain name and its plural too. Only whole words count as a name.
  const plain = c => c.replace(/^Micro - /, '').split(' (')[0];
  const nonGardenNames = () => {
    const p = A.state.plan,
      eng = A.state.engine;
    const crops = [...new Set(p.varieties.map(v => v.cropId).concat(p.plantings.map(x => x.cropId)))].map(id => eng.crop(id)?.name).filter(Boolean);
    const forms = c => [c, c + 's', c + 'es', c.replace(/y$/, 'ies'), c.replace(/s$/, '')];
    return [...p.varieties.map(v => v.name), ...crops.flatMap(c => [...forms(c), ...forms(plain(c))])]
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);
  };
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const endsWithWords = (name, phrase) => (' ' + norm(name)).endsWith(' ' + phrase);
  const askGarden = list =>
    ask(
      'Which garden?',
      options(
        list.map(g => g.name),
        'garden',
        name => name,
        () => ''
      ),
      'Choose the garden you mean: ' + list.map(g => g.name).join(', ') + '.',
      'garden'
    );
  function gardenMatch(q, list = A.state.engine.plan.gardens) {
    const raw = String(q ?? ''),
      t = norm(raw);
    const fullHits = list.filter(g => includes(t, g.name));
    const full = fullHits.filter(g => !fullHits.some(o => o !== g && o.name.length > g.name.length && includes(norm(o.name), g.name)));
    if (full.length) return { gardens: full, names: full.map(g => g.name), exact: true };
    const active = list.filter(g => g.active !== false);
    const masked = without(raw, nonGardenNames()),
      clean = norm(masked.replace(/~/g, ' '));
    const cut = (' ' + masked + ' ')
      .replace(new RegExp('\\bbed\\s*(?:number\\s*)?(?:\\d+|[a-z]|' + Object.keys(numberWords).join('|') + ')\\b', 'gi'), '~')
      .replace(/\b\d{4}-\d\d-\d\d\b/g, '~')
      .replace(new RegExp('(?:^|\\s)(?:' + WHEN.source.slice(1, -1) + ')(?=\\s|$|[.,!?;:])', 'gi'), ' ~')
      .replace(/\b(?:for\s+(?:personal\s+use|commercial(?:\s+use)?|sale)|to\s+\d+(?:\.\d+)?\s*(?:ft|feet|foot|days?)?)\b/gi, '~');
    const bound = s => {
      const re = new RegExp('(?:^|[^a-z0-9])(' + escRe(s).replace(/ /g, '\\s+') + ')(?=$|[^a-z0-9])', 'gi');
      for (const m of cut.matchAll(re)) {
        const start = m.index + m[0].length - m[1].length;
        const end = start + m[1].length;
        const prev = cut.slice(0, start).match(/([a-z0-9]+)\s*$/i);
        const next = cut.slice(end).match(/^\s*([a-z0-9]+)/i);
        const prevOk = !prev || NEXT_OK.has(prev[1].toLowerCase());
        const nextOk = !next || NEXT_OK.has(next[1].toLowerCase());
        if (prevOk && nextOk) return true;
      }
      return false;
    };
    const suffixSet = new Set();
    for (const g of active) {
      const words = norm(g.name).split(' ').filter(Boolean);
      for (let i = 1; i < words.length; i++) {
        const s = words.slice(i).join(' ');
        if (shortOk(s)) suffixSet.add(s);
      }
    }
    const hitSuffixes = [...suffixSet]
      .filter(s => includes(clean, s) && bound(s))
      .sort((a, b) => b.length - a.length);
    const maxSuffixes = hitSuffixes.filter(s => !hitSuffixes.some(o => o !== s && o.length > s.length && includes(o, s)));
    if (maxSuffixes.length === 1) {
      const s = maxSuffixes[0];
      const ended = active.filter(g => endsWithWords(g.name, s));
      const heldBy = active.filter(g => includes(norm(g.name), s));
      if (ended.length === 1 && heldBy.length === 1) return { gardens: ended, names: [s], exact: false };
      if (heldBy.length > 1) return { gardens: [], ambiguous: heldBy, names: [s], exact: false };
    }
    if (maxSuffixes.length > 1) {
      const matched = [];
      for (const s of maxSuffixes) {
        for (const g of active.filter(x => includes(norm(x.name), s))) {
          if (!matched.includes(g)) matched.push(g);
        }
      }
      if (matched.length > 1) return { gardens: matched, names: maxSuffixes, exact: false };
    }
    for (const m of cut.matchAll(/\b(?:in|into|from|at|to|for)\s+(?:the\s+)?([^~,.!?:;]+)/gi)) {
      const phrase = norm(m[1]);
      if (!shortOk(phrase)) continue;
      const heldBy = active.filter(g => includes(norm(g.name), phrase));
      if (heldBy.length > 1) return { gardens: [], ambiguous: heldBy, names: [phrase], exact: false };
    }
    return { gardens: [], names: [], exact: false };
  }
  const known = (q, kind) => {
    const p = A.state.plan;
    const extra = q && kind !== 'count' ? gardenMatch(q, p.gardens).names : [];
    return [...p.gardens.map(g => g.name), ...nonGardenNames(), ...extra]
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);
  };
  const without = (text, names) =>
    [...new Set(names.map(n => n.toLowerCase()))].reduce(
      (s, n) => (s.includes(n) ? s.replace(new RegExp('(^|[^a-z0-9])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[^a-z0-9])', 'g'), '$1~') : s),
      String(text).toLowerCase()
    );
  const OTHER = /\b(?:hundred|thousand|million|dozen|half|quarter|couple|few|several|oz|ounces?|kg|kilos?|tons?|box(?:es)?|flats?|cases?|crates?|bins?|baskets?|bags?|totes?|buckets?)\b/;
  function amount(q, kind) {
    const raw = without(q, known(q, kind))
      .replace(/\b\d{4}-\d\d-\d\d\b/g, ' ')
      .replace(/\blot\s+\S+/g, ' ')
      .replace(spelled, w => numberWords[w])
      .replace(/(\d)\s*~\s*(?=(?:seeds?|heads?|stems?|bunch(?:es)?)\b)/g, '$1 ')   // “30 Sable Sprite seeds”
      .replace(/\bbed\s*(?:number\s*|#\s*)?\d+\b/g, ' ');
    const all = Array.from(
      raw.matchAll(
        /(?:^|\s)(\d+(?:\.\d+)?)\s*(pounds?|lbs?|bu|bunch(?:es)?|pints?|each|heads?|stems?|grams?|g|seeds?|clamshells?|quarts?)\b/g
      )
    );
    if (
      all.length > 1 ||
      /\b(?:hundred|thousand|million|point)\b/.test(raw) ||
      /(?:^|\s)[−+.-]\s*\d|\b\d+\s+\d+\s*(?:lb|pound|gram|seed)|\d\s*(?:to|or|through|[-–])\s*\d/.test(
        raw.replace(/\d{4}-\d\d-\d\d/g, '')
      ) ||
      /[\d][,/–-]\d|\b(?:half|and a half|quarter|dozen|minus|negative)\b|[-.]\d+(?![\d.])\s*(?:lb|seed|pound|gram)\b/.test(
        raw.replace(/\d{4}-\d\d-\d\d/g, '').replace(/\d+\.\d+/g, '')
      )
    )
      return { invalid: true };
    if (!all.length) return {};
    // Whatever number is left over was said too: “forty two”, “2 lb 4 oz”, “3 boxes of 8 lb”. Taking one part would save a wrong amount.
    const left = raw.replace(all[0][0], ' ');
    if (/\d/.test(left) || OTHER.test(left)) return { invalid: true };
    return { qty: Number(all[0][1]), unit: units[all[0][2]] };
  }
  // A weekday means the last one (today included) for work already done, and the next one for work to come.
  function dateOf(said, past) {
    const f = farm(),
      q = without(said, known(said)),
      t = norm(q),
      m = q.match(/\b(\d{4}-\d\d-\d\d)\b/);
    if (m) return f.date(m[1]) ? m[1] : 'invalid';
    // A day said in words Scout does not know is never taken as today.
    if (
      /\b\d+(?:st|nd|rd|th)\b|\b(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|\w+teenth|twentieth|thirtieth)\b|\b(?:other day|before last|a week ago|recently|earlier|a while|days? ago|last night|weekend|the end of)\b/.test(
        t
      )
    )
      return 'invalid';
    if (/\b(?:last|next) (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(t) || /\d+\/\d+/.test(q))
      return 'invalid';
    const shift = t.match(/(?:in|by|for) (\d+|one|two|three|four|five|six|seven) days?$/);
    if (shift) {
      const d = Number(shift[1]) || numberWords[shift[1]];
      return d > 0 && d < 366 ? f.add(A.today(), d) : 'invalid';
    }
    if (/\bday before yesterday\b/.test(t)) return f.add(A.today(), -2);
    if (/\bday after tomorrow\b/.test(t)) return f.add(A.today(), 2);
    if (/\btomorrow\b/.test(t)) return f.add(A.today(), 1);
    if (/\byesterday\b/.test(t)) return f.add(A.today(), -1);
    if (/\btoday\b/.test(t)) return A.today();
    const week = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const short = t.match(/\b(?:on|this|until|till|to|by) (sun|mon|tues?|weds?|thu(?:rs?)?|fri|sat)\b/) || t.match(/\b(tues?|weds?|thu(?:rs?)?|fri)\b/) || t.match(/\b(sun|mon|sat)(?= (?:morning|afternoon|evening)\b|$)/);
    const i = week.findIndex(day => includes(t, day) || (short && day.startsWith(short[1].slice(0, 3))));
    if (i >= 0) {
      const ahead = (7 + i - new Date(A.today() + 'T12:00:00').getDay()) % 7;
      return f.add(A.today(), past ? ahead && ahead - 7 : ahead || 7);
    }
    if (
      /\b(?:last|next|ago|yesterday|week|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b|\d+\/\d+/.test(
        t
      )
    )
      return 'invalid';
    if (past && /\bon (?!hand\b|time\b|the (?:map|vine|plant)\b|~)/.test(q.replace(/[^a-z0-9~]+/g, ' '))) return 'invalid';
    return '';
  }
  // Where the grower said the work was: a garden of the plan and perhaps a bed. A place the plan does not have is said, never skipped.
  function placeOf(q, chosenGarden) {
    const t = norm(q),
      eng = A.state.engine;
    let gardens = [];
    if (chosenGarden) {
      const picked = eng.plan.gardens.find(g => g.name === chosenGarden);
      if (!picked) return { error: held('There’s no garden called “' + chosenGarden + '” in the plan.') };
      gardens = [picked];
    } else {
      const match = gardenMatch(q, eng.plan.gardens);
      if (match.ambiguous) return { error: askGarden(match.ambiguous) };
      gardens = match.gardens;
    }
    if (gardens.length > 1) return { error: held('Tell me one garden at a time.') };
    const n = t.match(/\bbed (?:number )?(\d+|[a-z]+)\b/),
      bed = n ? String(numberWords[n[1]] ?? n[1]) : '';
    const rest = norm(without(q, known(q)).replace(/~/g, ' '))
      .replace(/\b(?:put|push|move) (?:off|back)\b|\bharden(?:ed|ing)? off\b/g, ' ')
      .replace(/\bbed (?:number )?\w+/g, ' ')
      .replace(/\b(?:in|by|for) (?:\d+|[a-z]+) days?\b/g, ' ');
    const lost =
      !gardens.length &&
      rest.match(
        /\b(?:in|into|to|from|at|off) (?:the )?((?!the\b|field\b|nursery\b|ground\b|bulk\b|total\b|cooler\b|today\b|this\b|morning\b|afternoon\b|noon\b|all\b|greenhouse\b|tomorrow\b|stock\b|\w+day\b|mon\b|tues?\b|weds?\b|thu(?:rs?)?\b|fri\b|sat\b|sun\b)[a-z]\w*(?: [a-z0-9]+)?)/
      );
    if (lost) return { error: held('There’s no garden called “' + lost[1] + '” in the plan.') };
    if (bed && !gardens.length) return { error: held('Which garden is bed ' + bed + ' in?') };
    if (bed && !eng.plan.beds.some(b => b.gardenId === gardens[0].id && norm(b.bed) === norm(bed)))
      return { error: held(gardens[0].name + ' has no bed ' + bed + ' in the plan.') };
    return { garden: gardens[0], bed };
  }
  // Every word has to be used, or nothing is offered. A word Scout skips is how "a dozen", "some of" or "after Friday" would be
  // saved as something else. Each part that carries meaning (one place, one day, one amount) is taken out once, in the form the
  // rest of this file reads; whatever is then left was not understood, and the grower is told which words.
  const SMALL = 'the a an of our my in into from at to for on just now';
  const WORDS = {
    harvest: 'picked harvested cut pulled dug gathered bunched record log add enter harvest pick good marketable ripe fresh field',
    count: 'i we counted count set update seed seeds stock left remaining there are have',
    done: 'sowed sown sowing sow transplanted transplant finish finished complete completed mark done record log task job',
    delay: 'delay postpone reschedule move task job sow sowing transplant hardening potting',
    skipTask: 'skip task job sow sowing transplant hardening potting',
    taskNote: 'add leave note task job sow sowing transplant hardening potting',
    planting: 'set mark make record change update as',
    reply: 'i mean meant',
  };
  const DAY = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|weds?|thu(?:rs?)?|fri|sat|sun';
  const WHEN = new RegExp(
    ' ((?:on|until|till|by|to) )?((?:the )?day before yesterday|(?:the )?day after tomorrow|(?:this )?(?:' +
      DAY +
      ')|today|yesterday|tomorrow|this (?=morning|afternoon|evening)|\\d{4} \\d\\d \\d\\d)(?: ?(?:morning|afternoon|evening))? '
  );
  const SMALL_SET = new Set(SMALL.split(' '));
  const SHORT_SKIP = new Set(
    (
      SMALL +
      ' ' +
      Object.values(WORDS).join(' ') +
      ' ' +
      Object.keys(units).join(' ') +
      ' ' +
      Object.keys(numberWords).join(' ') +
      ' ' +
      DAY.replace(/\|/g, ' ') +
      ' today tomorrow yesterday morning afternoon evening noon day days week weeks bed beds greenhouse nursery cooler ground bulk total stock this all personal commercial sale length window tape drip lines line ft feet foot planting plantings dtm maturity'
    ).split(' ')
  );
  const NEXT_OK = new Set(
    (
      SMALL +
      ' ' +
      Object.values(WORDS).join(' ') +
      ' ' +
      Object.keys(units).join(' ') +
      ' ' +
      Object.keys(numberWords).join(' ') +
      ' i we ive weve have bed beds dtm window length lines line tape drip personal commercial sale'
    ).split(' ')
  );
  const shortOk = phrase => {
    const words = phrase.split(' ').filter(Boolean);
    if (!words.length) return false;
    if (words.length === 1) return words[0].length >= 2 && !SHORT_SKIP.has(words[0]) && !/^\d+$/.test(words[0]);
    return words.some(w => !SMALL_SET.has(w) && !/^\d+$/.test(w));
  };
  // A character norm() would drop (½, %, +, &, /) could carry meaning, so it stops the offer rather than vanish.
  const odd = q => (String(q ?? '').match(/[^\p{L}0-9\s.,'’"“”:#!?()\u2013-]/u) || [''])[0];
  function unread(q, kind) {
    if (!WORDS[kind]) return '';
    let t =
      ' ' +
      norm(without(q.replace(/(\d)(?=(?:lbs?|pounds?|g|grams?|bunch|heads?|stems?|pints?|seeds?|ft|feet|days?)\b)/gi, '$1 '), known(q, kind))) +
      ' ';
    const take = (...forms) => forms.forEach(re => (t = t.replace(re, ' ')));
    take(/^ (?:hey )?(?:scout )?(?:(?:can|could|would|will) you )?(?:please )?/, / please $/);
    if (kind !== 'count') take(/^ (?:(?:i|we)(?: have)?|ive|weve) /);
    if (kind === 'harvest') take(/ brought in /);
    if (kind === 'count') take(/ on hand /, / lot (?!of )\S+ /);
    if (kind === 'delay') take(/ (?:push|put|move) (?:back|off) /, new RegExp(' (?:by|for|in) (?:\\d+|one|two|three|four|five|six|seven) days? '));
    take(/ direct sow(?:ed|n|ing)? /, / plant(?:ed|ing)? out /, / pot(?:ted|ting)? up /, / harden(?:ed|ing)? off /);
    if (kind === 'done' && /\b(?:sow|pot)/.test(norm(q))) take(/ nursery /, / greenhouse /);
    // one place
    if ((t.match(/ beds? /g) || []).length > 1) return 'bed … bed';
    take(/ (?:this|the selected) bed /, new RegExp(' bed (?:number )?(?:\\d+|[a-z]|' + Object.keys(numberWords).join('|') + ') '));
    // one day, and only where a day has a use: a count and a planting change are always as of now
    const day = t.match(WHEN);
    if (day) {
      const now = /^(?:today|this $)/.test(day[2]),
        ahead = /^(?:until|till|by|to) /.test(day[1] || '');
      if ((ahead && kind !== 'delay') || (!now && (['count', 'planting', 'reply'].includes(kind) || !dateOf(q)))) return day[0].trim();
      take(WHEN);
    }
    // one amount
    if (kind === 'harvest' || kind === 'count')
      t = t.replace(spelled, w => numberWords[w]).replace(new RegExp(' \\d+(?: \\d+)? (?:' + Object.keys(units).join('|') + ') '), ' ');
    if (kind === 'planting') {
      if (!/\b(?:personal|commercial|sale)\b/.test(t)) take(/ \d+(?: \d+)?(?: (?:ft|feet|foot|days?))? /);
      take(
        / (?:the )?(?:planting length|length of (?:the )?planting|days to harvest|days to maturity|dtm|harvest window|harvest days|drip lines|tape lines|lines of tape|drip tape lines|personal use|commercial(?: use)?|for sale|sale) /
      );
    }
    const vocabulary = new Set((SMALL + ' ' + WORDS[kind]).split(' '));
    return t
      .split(' ')
      .filter(w => w && !vocabulary.has(w))
      .slice(0, 3)
      .join(' ');
  }
  function verb(q) {
    const t = norm(q)
      .replace(/^(?:hey )?scout /, '')
      .replace(/^(?:(?:can|could|would) you )?(?:please )?/, '');
    if (/^(?:actions|planner actions|what can you do|what can i do|do something)$/.test(t)) return 'menu';
    if (/^(?:undo|undo that|undo last action|undo last change|undo the last change|take that back)$/.test(t)) return 'undo';
    if (/^(?:redo|redo that|redo last action)$/.test(t)) return 'redo';
    if (
      /^(?:set|mark|make|record|change|update)\b/.test(t) &&
      /\b(?:planting length|length of (?:the )?planting|days to harvest|days to maturity|dtm|harvest window|harvest days|drip lines|tape lines|lines of tape|personal use|commercial|for sale)\b/.test(
        t
      )
    )
      return 'planting';
    if (
      /^(?:record |log |add |enter |we |i |ive |weve |have |just )*(?:harvest(?:ed)?|picked|pick)\b/.test(t) ||
      /^(?:record|log|enter) .*\b(?:harvest|picked|harvested)\b/.test(t)
    )
      return 'harvest';
    if (
      /^(?:seed count|count|i counted|we counted|counted|set (?:the )?(?:stock|seed count)|update (?:the )?(?:stock|seed count)|i have \d+ (?:seeds|g)\b)/.test(
        t
      )
    )
      return 'count';
    if (
      /^(?:delay|postpone|push back|put off|reschedule|move)\b/.test(t) &&
      /\b(?:sow|sowing|plant|transplant|tasks?|jobs?|harvest|pot|harden|until|tomorrow|days?)\b/.test(t) &&
      !/\b(?:bed|planting|succession|garden)\b/.test(t)
    )
      return 'delay';
    if (/^skip (?!it$|this$|this stop|stop$|the stop)/.test(t)) return 'skipTask';
    if (/^(?:add |leave )?(?:task note|note (?:on|for) (?:the )?task)\b/.test(t)) return 'taskNote';
    if (
      /^(?:(?:i|we|ive|weve) (?:have )?(?:just )?)?(?:sowed|sown|transplanted|planted out|potted up|hardened off)\b/.test(t) ||
      /^(?:record|log) (?:a |the )?(?:sowing|transplant|potting|hardening|task)\b/.test(t) ||
      (/^(?:finish|complete|mark) .+/.test(t) && /\b(?:task|sow|sowing|plant out|planting out|pot up|hardening)\b/.test(t))
    )
      return 'done';
    if (/^(?:remind me to|create (?:a )?(?:bed )?(?:reminder|follow up)|add (?:a )?(?:bed )?(?:job|reminder|follow up))\b/.test(t))
      return 'job';
    if (/^(?:show|set|go to|change) (?:the )?(?:planning date|date|calendar|map on)\b/.test(t)) return 'date';
    return '';
  }
  const isDone = kind => ['harvest', 'done'].includes(kind);
  // Only a statement of what was picked or counted can become a record. An order, a wish or a question cannot.
  function told(q, kind) {
    const t = norm(without(q, known(q, kind)));
    const said = t.replace(/^(?:hey )?scout /, '').replace(/^(?:can|could|would) you (?:please )?/, '');
    if (kind === 'count' && /^(?:hey )?(?:scout )?(?:please )?(?:set|update) (?:the )?(?:stock|seed count)\b/.test(norm(q))) return true;
    if (/\b(?:wants?|wanted|needs?|needed|orders?|ordered|asks?|asked|says?|like|likes|promised?|could|can|should|will|have to|chefs?|restaurants?|customers?|by (?:noon|\w+day|tomorrow))\b/.test(said)) return false;
    return (
      kind === 'harvest'
        ? /\b(?:picked|harvested|cut|pulled|dug|gathered|brought in|bunched)\b|^(?:record|log|enter|add) (?:a |the )?(?:harvest|pick)\b/
        : /\b(?:count|counted|left|remaining|on hand|(?:i|we) have \d+|stock)\b/
    ).test(said);
  }
  function parse(q, kind = verb(q)) {
    const said = norm(q),
      head = kind === 'taskNote' ? q.split(':')[0] : q,
      t = norm(without(head, known(head, kind))),
      d = { kind, raw: q, query: said };
    if (/[;\n]|\b(?:wasn t|aren t|don t|didn t|wouldn t|isnt|without|unless|unsure|perhaps|possibly|whether|excluding)\b/.test(t))
      return { reject: 'Give one definite request at a time.' };
    if (!kind) return null;
    if (['menu', 'undo', 'redo'].includes(kind)) return d;
    const sign = odd(head);
    if (sign) return { reject: `I can’t read “${sign}”, so nothing is offered. Say it in words and whole numbers.` };
    if (['harvest', 'count'].includes(kind) && !told(q, kind))
      return { reject: kind === 'harvest' ? 'Say what was picked, for example “I picked 8 lb tomatoes in House A bed 2”.' : 'Say what you counted, for example “Count 30 seeds Sable Sprite”.' };
    if (
      /\b(?:probably|wasnt|havent|should|might|almost|around|about|roughly|approximately|either|correction|not yet|no longer)\b/.test(t)
    )
      return { reject: 'Give one definite request with the exact amount.' };
    if (
      /\b(?:dont|not|didnt|never|did not|except|if|maybe|might|wouldnt|ignore|instead|cancel|delete|reset|remove|invoice|email|charge|pump|valve|spray|controller|irrigate|send|approve)\b/.test(
        t
      ) ||
      /\b(?:and then|then|or|but|also)\b/.test(t) ||
      (/\b(?:and|plus)\b/.test(t) && kind !== 'job') ||
      (q.includes('?') && !/^(?:can|could|would) you /.test(t))
    )
      return { reject: 'Please request one definite action at a time.' };
    if (['harvest', 'count'].includes(kind)) Object.assign(d, amount(q, kind));
    if (kind === 'count' && /\b(?:yesterday|tomorrow|last|on order|originally|used to|expected|need)\b/.test(t))
      return { reject: 'Count the usable stock on hand now, one lot at a time.' };
    if (kind === 'count' && /\b(?:add|arrived|received|more|less|extra|plus|minus|ordered|delivery|used)\b/.test(t)) d.invalid = true;
    if (
      kind === 'harvest' &&
      /\b(?:total|more|additionally|remaining|on hand|shipped|sold|culls?|waste|discarded|rejected|damaged|unmarketable|lost)\b/.test(t)
    )
      d.invalid = true;
    if (kind !== 'count') d.date = dateOf(q, isDone(kind));
    if ((q.match(/\b(?:today|yesterday|tomorrow|\d{4}-\d\d-\d\d|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/gi) || []).length > 1)
      return { reject: 'Give one date at a time.' };
    const lost = d.invalid ? '' : unread(kind === 'taskNote' ? q.split(':')[0] : q, kind);
    if (lost) return { reject: 'I didn’t follow “' + lost + '”, so nothing is offered. Say it without that, or use the planner’s own form.', lost };
    if (kind === 'delay' && /\b(?:by|for) (\d+|one|two|three|four|five|six|seven) days?$/.test(t)) {
      const n = t.split(' ').at(-2);
      d.offset = numberWords[n] || Number(n);
    }
    if (kind === 'taskNote') {
      const i = q.indexOf(':');
      if (i !== -1) {
        d.text = q.slice(i + 1).trim();
        d.query = norm(q.slice(0, i));
        d.date = dateOf(q.slice(0, i));
      }
    }
    if (kind === 'job')
      d.text = q
        .replace(/^(?:hey )?scout[, ]+/i, '')
        .replace(/^(?:remind me to|(?:create|add) (?:a )?(?:bed )?(?:job|reminder|follow[- ]up))[: ]*/i, '')
        .trim();
    return d;
  }
  function quantity(d, allowed) {
    if (d.invalid) return held('Give me one exact amount with its unit. For splits, adjustments or culls, use the full form.');
    if (d.qty == null)
      return ask('How much?', [], 'Enter a number and unit, such as “' + (d.kind === 'count' ? '30 seeds' : '4 lb') + '”.', 'amount');
    if (d.unit === 'each' && !allowed.includes('each') && allowed.includes('head')) d.unit = 'head';
    if (!Number.isFinite(d.qty) || d.qty < 0 || (d.kind === 'harvest' && d.qty === 0)) return held('That amount doesn’t look right. Tell me the number again.');
    if (!allowed.includes(d.unit))
      return held('That one is recorded in ' + allowed.join(' or ') + '.');
  }
  function count(d) {
    const q = quantity(d, ['seeds', 'g']);
    if (q) return q;
    const raw = LRFRiver.parse(d.raw);
    if (d.unit === 'seeds' && !Number.isSafeInteger(d.qty)) return held('Use a whole number of seeds.');
    const names = A.state.plan.varieties.filter(v => v.active !== false && !v.deleted && includes(d.query, v.name));
    if (!d.variety && names.length > 1)
      return ask(
        'Which variety?',
        options(
          names.map(v => v.name),
          'variety',
          s => s,
          () => ''
        ),
        '',
        'variety'
      );
    const variety = d.variety || raw?.args?.variety || names[0]?.name;
    if (!variety) return ask('Which variety?', [], 'Use the variety name on the seed packet.', 'variety');
    const args = { variety, quantity: d.qty, unit: d.unit };
    const lot = d.lot || raw?.args?.lot || d.raw.match(/\blot\s+(\S+)/i)?.[1];
    if (lot) args.lot = lot;
    const read = () => LRFFind.river.call('preview_seed_count', args);
    const r = read();
    if (r.status === 'lot')
      return ask(
        'Which lot?',
        options(
          r.choices,
          'lot',
          s => s,
          () => r.variety
        ),
        '',
        'lot'
      );
    if (r.status === 'variety')
      return ask(
        'Which variety?',
        options(
          r.choices.map(c => c.name + ' ' + c.crop),
          'variety',
          s => s,
          () => ''
        ),
        '',
        'variety'
      );
    if (r.status !== 'preview')
      return ask('Check the variety and unit', [], 'Use an existing usable lot, or open Seeds to review it.', 'variety');
    if (r.before === r.quantity) return held('The lot already has ' + r.before + ' ' + r.unit + '.');
    return action(
      'Update seed count',
      [
        [r.variety, r.lot ? 'Lot ' + r.lot : 'On hand'],
        ['Previous count', r.before + ' ' + r.unit],
        ['New count', r.quantity + ' ' + r.unit],
        ['All usable lots', r.onHand + ' ' + r.unit],
      ],
      () =>
        A.editStock(
          r.variety + ' · Counted ' + r.quantity + ' ' + r.unit,
          (lib, ctx) => S.updateLot(lib, r.lotId, { quantity: r.quantity }, 'count', ctx),
          r.variety
        ),
      () => {
        const fresh = read();
        return fresh.lotId === r.lotId && fresh.before === r.quantity;
      },
      'seeds',
      { key: r.lotId, source: 'This replaces the lot count. It does not add stock.' }
    );
  }
  function bedFrom(d, selected) {
    const f = farm(),
      query = d.query,
      eng = A.state.engine;
    let found = [],
      ambiguous = null;
    if (d.garden) {
      if (f.gardens.includes(d.garden)) found = [d.garden];
      else if (eng.plan.gardens.some(g => g.name === d.garden))
        return { error: held('Scout can’t record in ' + d.garden + ' yet. Use the planner’s own form.') };
      else return { error: held('There’s no garden called “' + d.garden + '” in the plan.') };
    } else if (!d.bed) {
      const match = gardenMatch(d.raw || query, eng.plan.gardens);
      if (match.ambiguous) ambiguous = match.ambiguous;
      else if (match.gardens.length > 1) return { error: held('Choose one garden and one bed.') };
      else {
        found = match.gardens.map(g => g.name).filter(name => f.gardens.includes(name));
        if (!found.length && match.gardens.length === 1)
          return { error: held('Scout can’t record in ' + match.gardens[0].name + ' yet. Use the planner’s own form.') };
      }
    }
    const hits = Array.from(query.matchAll(/\bbed (?:number )?(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/g));
    if (hits.length > 1 || /\bbeds\b/.test(query)) return { error: held('Tell me one bed at a time.') };
    if (ambiguous) return { error: askGarden(ambiguous) };
    if (/\bhouse [a-z]\b/.test(query) && !found.length && !d.bed) return { error: held('That house is not in the plan.') };
    if (!found.length && !d.bed && d.raw && !/\bbed\b/.test(query)) {
      const { error, garden } = placeOf(d.raw);
      if (error) return { error };
      if (garden) return { error: held('Scout can’t record in ' + garden.name + ' yet. Use the planner’s own form.') };
    }
    if (!hits.length && /\bbed\b/.test(query) && !/\b(?:this|the selected) bed\b/.test(query) && !d.bed)
      return { error: ask('Which bed?', [], 'Try “House A bed 2”.', 'bed') };
    if (d.bed) return f.here(d.bed) ? { id: d.bed } : { error: held('Choose a current bed.') };
    if (hits.length) {
      const n = numberWords[hits[0][1]] || Number(hits[0][1]);
      if (!found.length)
        return {
          error: ask(
            'Which garden is bed ' + n + ' in?',
            options(
              f.gardens.map(g => f.resolve(g + ' bed ' + n).id).filter(Boolean),
              'bed',
              id => f.bed(id).location,
              () => ''
            ),
            '',
            'bed'
          ),
        };
      const id = f.resolve(found[0] + ' bed ' + n).id;
      if (!id) return { error: held('That bed isn’t in the plan. Check the garden and bed number.') };
      return { id };
    }
    return { id: found.length ? null : selected, garden: found[0] };
  }
  // A variety of the plan that the grower named and that none of these records holds.
  const otherVariety = (query, here) => {
    const named = A.state.plan.varieties.filter(v => v.active !== false && !v.deleted && includes(query, v.name)).map(v => v.name);
    const whole = named.filter(n => !named.some(o => o.length > n.length && includes(norm(o), n)));
    return whole.length && !whole.some(here) ? whole[0] : '';
  };
  // The same for a crop: “cherry tomatoes” are not tomatoes where the plan grows both.
  const singular = s =>
    norm(s)
      .replace(/toes\b/g, 'to')
      .replace(/ies\b/g, 'y')
      .replace(/([^s])s\b/g, '$1');
  const otherCrop = (query, here) => {
    const q = singular(query),
      eng = A.state.engine;
    const crops = [...new Set(A.state.plan.plantings.map(p => eng.crop(p.cropId)?.name).filter(Boolean).map(plain))];
    const named = crops.filter(n => includes(q, singular(n)));
    const whole = named.filter(n => !named.some(o => o.length > n.length && includes(singular(o), singular(n))));
    return whole.length && !whole.some(here) ? whole[0] : '';
  };
  function harvest(d, selected) {
    if (!farm().pages.some(p => p.id === 'harvest')) return held('Harvest recording is unavailable.');
    const date = d.date || A.today();
    if (!farm().date(date) || date > A.today()) return held('I can only record a harvest from today or earlier.');
    if (d.invalid) return quantity(d, []);
    const { id, garden, error } = bedFrom(d, selected);
    if (error) return error;
    const engine = A.seenEngine(),
      f = farm(),
      all = [];
    for (const bed of f.plan.beds) {
      if (!f.here(bed.id) || (id && id !== bed.id) || (garden && engine.gardenOf(bed)?.name !== garden)) continue;
      for (const row of engine.cropsAt(bed.id, E.s2d(date))) {
        const p = row.planting,
          name = engine.variety(p.varietyId)?.name || row.c.name;
        for (const prod of A.harvestProducts(p)) {
          const location = f.bed(bed.id).location;
          all.push({
            label: name + ' · ' + prod.name,
            location,
            p,
            prod,
            name,
            crop: row.c.name,
            key: JSON.stringify([p.id, prod.unit, prod.thing]),
            planted: planted(row),
            first: row.first && E.d2s(row.first),
            planned: () => {
              const y = engine.yieldOf(p, row);
              return (y && (engine.soldOf(p, row, y) || [y]).find(x => x.unit === prod.unit && (x.thing || '') === prod.thing)?.units) || 0;
            },
          });
        }
      }
    }
    const t = singular(d.crop || d.query);
    const match = all.filter(r => includes(t, singular(r.name)));
    const byCrop = all.filter(r =>
      [r.crop, r.prod.name].some(x => includes(t, singular(x)) || includes(t, singular(x.split(' (')[0])))
    );
    const told = d.crop ? null : otherVariety(d.query, r => all.some(x => x.name === r));
    if (told && !d.pick) return held(told + ' isn’t in the ground there on ' + dateLabel(date) + ' in the plan.');
    const strange = d.crop || d.pick || match.length ? '' : otherCrop(d.query, n => all.some(r => plain(r.crop) === n));
    if (strange) return held(strange + ' isn’t in the ground there on ' + dateLabel(date) + ' in the plan.');
    let list = d.pick ? all.filter(r => r.key === d.pick) : match.length ? match : byCrop;
    if (!list.length) {
      if (!all.length) return held('The plan has nothing to pick there on ' + dateLabel(date) + '.');
      if (id && !d.crop && !d.pick) list = all;
      else return ask('Which crop or variety?', [], 'Name the crop or a variety from the map.', 'crop');
    }
    if (list.length !== 1 || (!d.pick && !match.length && !byCrop.length)) {
      const opts = list
        .sort((a, b) => (a.first > date) - (b.first > date))
        .slice(0, 10)
        .map(r => ({
          field: 'pick',
          value: r.key,
          label: r.label,
          detail: r.location + ' · ' + r.planted + (r.first > date ? ' · first pick ' + dateLabel(r.first) : ' · picking now') + ' · ' + r.prod.unit,
        }));
      return ask(
        'Which planting?',
        opts,
        list.length > 10
          ? 'Showing the first ten. Type a garden and bed to narrow it down.'
          : 'Select the exact planting before recording.',
        'pick'
      );
    }
    const r = list[0],
      u = r.prod.unit;
    const q = quantity(d, [u]);
    if (q) return q;
    if (LRFForecast.counted(u) && !Number.isSafeInteger(d.qty)) return held('Use a whole number for ' + u + '.');
    const early = A.pickRefusal(r.p.id, date);
    if (early) return held(early);
    const data = { id: crypto.randomUUID(), plantingId: r.p.id, thing: r.prod.thing, unit: u, date, marketable: d.qty, culls: 0 };
    const duplicate = A.harvestEntries().some(
      e => e.plantingId === r.p.id && e.thing === r.prod.thing && e.date === date && e.marketable === d.qty && e.unit === u
    );
    return action(
      'Record harvest',
      [
        [r.name, r.prod.name],
        ['Location', r.location],
        ['Planting', r.planted],
        ['Picked', dateLabel(date)],
        ['Marketable', d.qty + ' ' + u],
        ['Culls', '0 ' + u],
      ],
      () => A.recordHarvest(data),
      () => A.harvestEntries().some(e => e.id === data.id && e.marketable === data.marketable && e.plantingId === data.plantingId),
      'harvest',
      {
        key: r.key,
        id: data.id,
        warning: [
          r.first > date && 'This planting’s first pick is planned for ' + dateLabel(r.first) + '. Check it is the right one.',
          duplicate && 'An identical pick is already recorded. Save only if this is a separate harvest.',
          r.planned() > 0 &&
            d.qty > r.planned() &&
            'That is more than this planting’s whole planned harvest (' + Math.round(r.planned()) + ' ' + u + '). Check the amount.',
        ]
          .filter(Boolean)
          .join(' '),
      }
    );
  }
  const taskName = t => t.line.variety?.name || t.line.name || t.line.crop?.name || '';
  const spots = x => x.items().map(i => A.state.engine.bedOf(A.state.engine.planting(i.id)?.bedId)).filter(Boolean);
  const where = (...rows) => {
    const list = [...new Set(rows.flatMap(spots).map(b => A.state.engine.gardenOf(b).name + (/^\d/.test(b.bed) ? ' bed ' : ' ') + b.bed))];
    return list.slice(0, 4).join(', ') + (list.length > 4 ? ' and ' + (list.length - 4) + ' more' : '');
  };
  const jobRows = (rows, items) => [
    [rows.length === 1 ? rows[0].title + ' · ' + taskName(rows[0]) : rows.length + ' jobs', dateLabel(rows[0].due)],
    [rows[0].half === 'field' ? 'Field' : A.nurseryWord('Nursery'), items.length + ' planting' + (items.length === 1 ? '' : 's')],
    [rows[0].sow ? 'For' : 'Where', where(...rows)],
  ];
  const checked = items => fn => items.every(i => fn(A.state.engine.planting(i.id), i.kind));
  /** Jobs done on a day, as one step (`plants`: how many went in, of the one planting they are, where it is not all of them): what the review shows, what it warns of (in words, and as `does` for whoever says it aloud), and the save. */
  function finished(rows, date, plants) {
    const now = A.today(),
      items = rows.flatMap(row => row.items()).map(i => (plants == null ? i : { ...i, plants })),
      data = jobRows(rows, items);
    if (!farm().date(date) || date > now) return held('I can only record work done today or earlier.');
    const long = rows.find(row => date < farm().add(row.due, -120));
    if (long)
      return held(
        long.title + ' · ' + taskName(long) + ' was planned for ' + dateLabel(long.due) + '. ' + dateLabel(date) + ' is too long before that. Check the date.'
      );
    const input = { date, follow: true },
      pre = A.previewWork(items, input, { firsts: true });
    if (pre.failed.length || pre.n !== items.length) return held(pre.failed[0]?.why || 'Some of this work cannot be recorded.');
    data.push(['Completed', dateLabel(date)]);
    const sow = rows.some(row => row.sow);
    if (sow) {
      const seed = items.map(i => A.sowingOf(A.state.engine.planting(i.id)));
      const totals = new Map();
      for (const x of seed) if (x && x.unit && x.estimate > 0) totals.set(x.unit, (totals.get(x.unit) || 0) + x.estimate);
      for (const [unit, n] of totals) data.push(['Planned use', +n.toFixed(4) + ' ' + unit]);
    }
    const stock = A.stockNow(),
      flags = [...new Set(rows.map(row => LRFSowView.riverFlag(row, stock)).filter(Boolean))];
    const warnings = [
      ...flags,
      pre.overlaps && pre.overlaps + ' new conflicts',
      pre.moved.length && 'Moves later work',
      pre.firsts.length && 'Changes a pick date',
    ].filter(Boolean);
    return action(
      'Record completed task',
      data,
      () => A.recordWork(items, input),
      () => checked(items)((p, k) => W.step(A.state.engine, p, k)?.done === date && (plants == null || A.state.engine.setOut(p) === plants)),
      'sow',
      {
        key: rows.map(row => row.key).join(' '),
        warning: warnings.join(' · '),
        does: { flags, overlaps: pre.overlaps, moved: pre.moved, firsts: pre.firsts },
        source: sow ? 'The planner deducts available stock using the planned quantity.' : '',
      }
    );
  }
  function tasks(d) {
    const all = LRFSowView.tasks().filter(t => ['open', 'part'].includes(t.state) && t.items().length);
    const t = d.query,
      now = A.today(),
      said = d.kind === 'done' && farm().date(d.date) ? d.date : now,
      gap = x => Math.round(Math.abs(E.s2d(x.due) - E.s2d(said)) / 864e5);
    if (
      /\b(?:irrigation|irrigate|watering|water|feed|fertilize|run|equipment|heating|vents?|orders?|harvest|delivery|payment|invoice|hydrawise|spray|all|every)\b/.test(
        t
      )
    )
      return held('I can’t record that one from here. You can do it in the planner.');
    if (!farm().pages.some(p => p.id === 'sow')) return held('Tasks are unavailable.');
    const sow = /\b(sow|sowing|sowed|sown)\b/.test(t),
      work = /\b(transplant|transplanted|plant out|planted out)\b/.test(t)
        ? 'field'
        : /\bharden/.test(t)
          ? 'harden'
          : /\bpot(?:ted|ting)? up/.test(t)
            ? 'potup'
            : '';
    const place = d.task ? {} : placeOf(d.kind === 'taskNote' ? d.query : d.raw, d.garden);
    if (place.error) return place.error;
    if (d.tasks) {
      // several jobs of one question (js/scoutguide.js): all of them, as they were asked about, or none
      const rows = all.filter(x => d.tasks.includes(x.key));
      return rows.length === d.tasks.length ? finished(rows, d.date || now, d.plants) : held('Some of these jobs have changed. Check Tasks.');
    }
    const inPlace = b => (!place.garden || b.gardenId === place.garden.id) && (!place.bed || norm(b.bed) === norm(place.bed));
    // A date with a note or a skip is the job's own day. Only that day's job will do.
    const onDay = ['taskNote', 'skipTask'].includes(d.kind) && d.date ? d.date : '';
    if (onDay === 'invalid') return held('Give the job’s date like 2027-07-02.');
    const sort = all.filter(x => (!sow || x.sow) && (!work || (!x.sow && x.items()[0].kind === work)) && (!onDay || x.due === onDay));
    const pool = place.garden ? sort.filter(x => spots(x).length && spots(x).every(inPlace)) : sort;
    const names = pool.filter(x => includes(t, taskName(x)));
    const crops = pool.filter(x => includes(t, x.line.crop?.name) || includes(t, x.line.crop?.name + 's'));
    const other = d.task ? '' : otherVariety(t, n => pool.some(x => x.line.variety?.name === n));
    if (other) return held('I don’t see an open job for ' + other + (place.garden ? ' in ' + place.garden.name : '') + '. Take a look in Tasks.');
    const strange = d.task || names.length ? '' : otherCrop(d.query, n => pool.some(x => plain(x.line.crop?.name || '') === n));
    if (strange) return held('I don’t see an open job for ' + strange + (place.garden ? ' in ' + place.garden.name : '') + '. Take a look in Tasks.');
    const named = names.length ? names : crops;
    // Work told with its day is the job planned nearest that day. Two weeks off is a guess, so the grower picks.
    const nearest = said === d.date ? Math.min(14, ...named.map(gap)) : 0;
    const matches = named.filter(x => gap(x) === nearest);
    let list = d.task
      ? all.filter(x => x.key === d.task)
      : matches.length
        ? matches
        : named.length
          ? [...named].sort((a, b) => gap(a) - gap(b))
          : place.garden || onDay
            ? []
            : pool.filter(x => x.due === now);
    if (!list.length)
      return held(
        place.garden && sort.some(x => spots(x).some(inPlace) && (includes(t, taskName(x)) || includes(t, x.line.crop?.name)))
          ? 'That job covers other beds too. Record it in Tasks.'
          : 'I don’t see an open job like that' + (place.garden ? ' in ' + place.garden.name + (place.bed ? ' bed ' + place.bed : '') : '') + '. Take a look in Tasks.'
      );
    if (list.length !== 1 || (!d.task && matches.length !== 1)) {
      const choices = list
        .slice(0, 12)
        .map(x => ({
          field: 'task',
          value: x.key,
          label: x.title + ' · ' + taskName(x),
          detail: dateLabel(x.due) + ' · ' + (x.sow ? 'for ' : '') + where(x),
        }));
      return ask('Which task?', choices, list.length > 12 ? 'Name a variety to narrow the list.' : 'Select the job you mean.', 'task');
    }
    const row = list[0],
      items = row.items(),
      key = row.key;
    const data = jobRows([row], items),
      check = checked(items);
    if (d.kind === 'delay') {
      // The same days Tasks offers: a late job moves on from today, never to a day already gone or out of the plan's year.
      const year = A.planYear(),
        floor = [now, year + '-01-01'].sort()[1],
        base = [row.due, floor].sort()[1];
      if (d.offset && d.offset < 366) d = { ...d, date: farm().add(base, d.offset) };
      if (!d.date || d.date === 'invalid')
        return ask(
          'Move it to which day?',
          [1, 2, 3].map(n => ({
            field: 'date',
            value: farm().add(base, n),
            label: dateLabel(farm().add(base, n)),
            detail: n + ' day' + (n === 1 ? '' : 's') + (base === row.due ? ' later' : ' from today'),
          })),
          'Or enter a date like 2027-06-30.',
          'date'
        );
      if (d.date <= row.due) return held('Choose a date after ' + dateLabel(row.due) + '.');
      if (d.date < floor || d.date > year + '-12-31') return held('Choose a day from ' + dateLabel(floor) + ' to the end of ' + year + '.');
      const changes = items.map(i => W.delay(A.state.engine, A.state.engine.planting(i.id), i.kind, d.date));
      if (changes.some(x => !x)) return held('Review the dates in Tasks before moving this group.');
      const changed = changes.filter(x => x.moves).length;
      data.push(['New due date', dateLabel(d.date)]);
      return action(
        'Reschedule task',
        data,
        () => A.delayWork(items, d.date, { quiet: true }),
        () => check((p, k) => W.delayOf(p, k)?.to === d.date || E.d2s(W.step(A.state.engine, p, k).planned) === d.date),
        'sow',
        {
          key,
          warning: changed
            ? 'This can move later work and the harvest window for ' + changed + ' planting' + (changed === 1 ? '' : 's') + '.'
            : '',
        }
      );
    }
    if (d.kind === 'skipTask' && d.date && d.date !== row.due) return held('Select the task by its due date in Tasks.');
    if (d.kind === 'skipTask')
      return action(
        'Skip task',
        data,
        () => A.skipWork(items, now),
        () => check((p, k) => W.skipOf(p, k) === now),
        'sow',
        { key, source: 'Removes this job from the open list without marking it done.' }
      );
    if (d.kind === 'taskNote') {
      if (!d.text) return ask('What should the task say?', [], 'Type the note to attach.', 'text');
      if (d.text.length > 400) return held('Keep this task note under 400 characters.');
      const old = [...new Set(items.map(i => W.noteOf(A.state.engine.planting(i.id), i.kind)).filter(Boolean))];
      if (old.length) data.push(['Replaces', old.join(' · ')]);
      data.push(['New note', d.text]);
      return action(
        'Change task note',
        data,
        () => A.noteWork(items, d.text),
        () => check((p, k) => W.noteOf(p, k) === d.text),
        'sow',
        { key }
      );
    }
    if (
      /\b(?:partial|part|some|half|one|two|three|four|five|six|seven|eight|nine|ten|trays?|cells?|seeds?|all but)\b/.test(
        norm(without(d.raw, known(d.raw, d.kind))).replace(/\bbed (?:number )?\w+/g, '')
      ) ||
      /\d/.test(norm(without(d.raw, known(d.raw, d.kind))).replace(/\d{4} \d{2} \d{2}/g, '').replace(/\bbed (?:number )?\d+/g, ''))
    )
      return held('For part of a job, or your own count, use the full form in Tasks.');
    return finished([row], d.date || now);
  }
  function job(d, selected) {
    const f = farm(),
      { id, error } = bedFrom(d, selected);
    if (error) return error;
    if (!id) return ask('Where is this job?', [], 'Give the garden and bed, for example “House A bed 2”.', 'bed');
    if (!d.text || d.text.length > 400) return ask('What should I add?', [], 'Enter the job in your own words.', 'text');
    if (!d.date || !f.date(d.date))
      return ask(
        'When is it due?',
        [0, 1, 2].map(n => ({ label: dateLabel(f.add(A.today(), n)), field: 'date', value: f.add(A.today(), n) })),
        'Choose the due date for the Walk.',
        'date'
      );
    if (f.records().some(r => r.text === d.text && r.location === f.bed(id).location && r.due === d.date))
      return held('This job is already on the Walk.');
    if (!A.feature('water')) return held('Walk jobs are unavailable.');
    const record = f.draft(id, d.text, d.date, A.state.plan);
    return action(
      'Add a Walk job',
      [
        ['Bed', record.location],
        ['Job', record.text],
        ['Due', dateLabel(record.due)],
      ],
      () => f.confirm(record),
      () => f.records().some(j => j.text === record.text && j.location === record.location && j.due === record.due),
      'sow',
      { key: id, source: 'This adds a Walk job without sending an alert.' }
    );
  }
  // Change only the chosen planting, using the same edits as its Map card.
  function planting(d, selected) {
    const f = farm(),
      eng = A.seenEngine(),
      at = A.state.date;
    if (!f.pages.some(p => p.id === 'map')) return held('Map is unavailable.');
    const { id, error } = bedFrom(d, selected);
    if (error) return error;
    if (!id) return ask('Which bed?', [], 'Give the full location, such as House A bed 2.', 'bed');
    const all = eng.cropsAt(id, at),
      loc = f.bed(id).location;
    if (!all.length) return held('No active planting in ' + loc + ' on ' + dateLabel(f.day) + '.');
    const other = d.plant ? '' : otherVariety(d.query, n => all.some(r => eng.variety(r.planting.varietyId)?.name === n));
    if (other) return held(other + ' isn’t in ' + loc + ' on ' + dateLabel(f.day) + ' in the plan.');
    const matches = all.filter(r => includes(d.query, eng.variety(r.planting.varietyId)?.name) || includes(d.query, r.c.name));
    const detail = r => eng.variety(r.planting.varietyId)?.name || r.c.name;
    const r = d.plant ? all.find(x => x.planting.id === d.plant) : matches.length === 1 ? matches[0] : null;
    if (!r)
      return ask(
        'Which planting?',
        all.map(x => ({ field: 'plant', value: x.planting.id, label: detail(x), detail: x.c.name + ' · ' + loc + ' · ' + planted(x) })),
        'Select the planting you mean.',
        'plant'
      );
    const p = r.planting,
      key = p.id,
      rows = [
        [detail(r), r.c.name],
        ['Location', loc],
        ['Planting', planted(r)],
        ['Map date', dateLabel(f.day)],
      ];
    const now = () => A.state.engine.planting(key);
    const t = d.query;
    if (
      /\b(?:all|every|default|entire|other|instead|except|by|increase|decrease|reduce|more|less|additional|from|tomorrow|yesterday|next)\b/.test(
        t
      )
    )
      return held('Use one planting on the current map date and give the new total.');
    if (
      [
        /\b(?:lines of tape|drip lines|tape lines)\b/,
        /\b(?:harvest window|harvest days)\b/,
        /\b(?:days to harvest|days to maturity|dtm)\b/,
        /\blength\b/,
        /\b(?:personal|commercial|for sale)\b/,
      ].filter(re => re.test(t)).length !== 1
    )
      return held('Change one planting setting at a time.');
    if (/\b(?:personal|commercial|for sale)\b/.test(t)) {
      if (/%|\bpercent\b/.test(d.raw)) return held('Choose a use for the entire planting in the planting card.');
      if (/\bpersonal\b/.test(t) && /\b(?:commercial|for sale)\b/.test(t)) return held('Choose one use.');
      const use = /\bpersonal\b/.test(t) ? 'personal' : 'commercial';
      const read = () => (LRFForecast.useOf(A.state.engine, now()).personal ? 'personal' : 'commercial');
      if (read() === use) return held('This planting is already marked ' + use + '.');
      rows.push(['Current use', read()], ['New use', use]);
      return action(
        'Change planting use',
        rows,
        () => A.setUse('planting', [key], use),
        () => read() === use,
        'map',
        {
          key,
          warning:
            use === 'personal' ? 'Excludes this planting from forecast revenue.' : 'Includes this planting in commercial forecasts.',
        }
      );
    }
    const raw = d.raw.toLowerCase().replace(/\bbed\s*(?:number\s*)?#?\d+\b/g, '');
    const nums = raw.match(/[+-]?(?:\d*\.)?\d+/g) || [];
    if (nums.length !== 1 || /\d[,/]\d/.test(raw))
      return held('Give the new total with one number, for example “Set planting length in House A bed 2 to 40 ft”.');
    const n = Number(nums[0]);
    const what = /\b(?:lines of tape|drip lines|tape lines)\b/.test(t)
      ? 'lines'
      : /\b(?:harvest window|harvest days)\b/.test(t)
        ? 'hw'
        : /\b(?:days to harvest|days to maturity|dtm)\b/.test(t)
          ? 'dtm'
          : 'length';
    if (what !== 'length' && /\b(?:ft|feet|foot|weeks?|months?|meters?|inches|hours?)\b/.test(raw))
      return held('Check the unit in the planting card.');
    if (what === 'lines') {
      const read = () => LRFWaterFeed.linesOf(A.state.engine, now(), at).lines;
      LRFWaterFeed.linesOps(eng, p, n, new Date().toISOString());
      if (read() === n) return held('The current count already matches.');
      const mates = LRFWaterFeed.lineMates(eng, p)
        .filter(x => x.id !== key)
        .map(x => A.cropLabel(x));
      rows.push(['Previous count', String(read() ?? 'Unknown')], ['Tape lines', String(n)]);
      return action(
        'Record tape lines',
        rows,
        () => A.setLines(key, n),
        () => read() === n,
        'map',
        {
          key,
          source: 'Updates the plan only. No irrigation is run.',
          warning: mates.length ? 'Also affects the shared bed for ' + mates.join(', ') + '.' : '',
        }
      );
    }
    if (
      what === 'length' &&
      (r.rack || r.ct || !/(?:\d|\s)\s*(?:ft|feet|foot)\b/.test(raw) || n < 1 || n > r.cap || !Number.isInteger(2 * n))
    )
      return held('Use feet in half-foot increments within the available bed length.');
    if (what !== 'length' && (!Number.isInteger(n) || n < 1 || n > (what === 'dtm' ? 730 : 400)))
      return held('Check the number of days in the planting card.');
    const edit = LRFPanels.edit;
    const [change, label] = what === 'length' ? edit.length(eng, p, n) : what === 'dtm' ? edit.dtm(p, n) : edit.picked(eng, p, n);
    const read = x => (what === 'length' ? x.len : what === 'dtm' ? x.c.dtm : x.harvestDays);
    const after = { ...p, ...change };
    for (const k of Object.keys(change)) if (change[k] === null) delete after[k];
    const sim = A.engineAfter([{ before: p, after }]),
      next = sim.calc(sim.planting(key));
    if (!next || read(next) !== n || read(r) === n)
      return held('This value matches the plan or can’t be applied here. Check the planting card.');
    const unit = what === 'length' ? ' ft' : ' days',
      field = what === 'length' ? 'Length' : what === 'dtm' ? 'Days to harvest' : 'Harvest window';
    rows.push([field, read(r) + unit + ' → ' + n + unit]);
    if (r.plants !== next.plants) rows.push(['Plants', r.plants + ' → ' + next.plants]);
    for (const [k, l] of [
      ['first', 'First pick'],
      ['last', 'Last pick'],
    ])
      if (+r[k] !== +next[k] && r[k] && next[k]) rows.push([l, dateLabel(E.d2s(r[k])) + ' → ' + dateLabel(E.d2s(next[k]))]);
    return action(
      'Edit planting',
      rows,
      () => A.updatePlanting(key, change, label),
      () => read(A.state.engine.calc(now())) === n,
      'map',
      { key, source: 'Applies to this planting only. The forecast will recalculate.' }
    );
  }
  // ── a planting moved to another day ──
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const NEAR = '(?:today|tomorrow|(?:the )?day after tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)';
  const SPAN = `(\\d{1,3}|an?|${Object.keys(numberWords).join('|')}) (day|week)s?`;
  // How far and which day, as they end a request. Group 1 is what stands before them.
  const FAR = [new RegExp(`^(.*?)\\b(?:by )?${SPAN} (later|earlier|sooner)$`), new RegExp(`^(.*?)\\b(?:(later|earlier|sooner) )?(?:by |for )?${SPAN}$`)];
  const ON_DAY = [`(${MONTH}) (\\d{1,2})(?: (\\d{4}))?`, `(?:the )?(\\d{1,2}) (?:of )?(${MONTH})(?: (\\d{4}))?`, `(${NEAR})`].map(
    day => new RegExp(`^(.*?)\\b(to |on |for |until |till )?${day}$`)
  );
  const MOVE_VERB = /^(move|shift|push|bump|slide|delay|postpone|reschedule|put|make)(?: |$)/;
  // Words of other work: a sowing, a pick or an order is not the planting itself.
  const OTHER_WORK = /\b(?:sow\w*|seed\w*|tasks?|jobs?|transplant\w*|pot|potting|harden\w*|harvest\w*|pick\w*|orders?|deliver\w*|meetings?|notes?|reminders?|date|calendar|map)\b/;
  // Words for a time that settle no day: "next week sometime", "early May". A request that holds nothing else is asked which day.
  const TIME = new RegExp(`^(?:days?|weeks?|weekends?|months?|years?|sometime|soon|later|earlier|sooner|early|late|mid|end|start|beginning|middle|spring|summer|fall|autumn|winter|${MONTH}|${NEAR})$`);
  const LOOSE = new RegExp(`^(?:to|by|for|on|until|till|in|around|about|a|an|the|of|some|few|couple|bit|little|next|last|this|or|so|back|off|out|up|forward|ahead|half|\\d+|${Object.keys(numberWords).join('|')})$`);
  const planDay = (year, month, day) => {
    const s = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`, d = E.s2d(s);
    return E.validDate(d) && E.d2s(d) === s ? s : '';
  };
  /**
   * What was said about moving a planting, or null where that isn't what was said. `what` names the planting ('' for the one that is
   * open), and `by` (days) or `day` says where it goes. With neither, the words settle no day: it is asked, never guessed. `lost`: words
   * that could mean something and were not understood, so nothing is offered. `reply`: the words answer a question about a move, so a
   * bare day is one too.
   */
  function moving(raw, reply = false) {
    const t = norm(String(raw ?? '').replace(/\b(\d{4})-(\d\d)-(\d\d)\b/g, (iso, y, m, d) => (MONTHS[m - 1] ? `${MONTHS[m - 1]} ${+d} ${y}` : iso)).replace(/\b(\d{1,2})(?:st|nd|rd|th)\b/gi, '$1'))
      .replace(/^(?:hey )?scout /, '')
      .replace(/^(?:(?:can|could|would|will) (?:you|we|i) )?(?:please )?/, '')
      .replace(/ please$/, '')
      .replace(reply ? /^(?:(?:no|actually|i meant|say|try|what about|how about) )+/ : /^(?:and|what about|how about) /, '');
    const verb = MOVE_VERB.exec(t)?.[1] || '', said = t.replace(MOVE_VERB, '');
    // "Back" and "up" can each mean sooner or later, so neither settles a day alone. To delay, put off or push back only means later.
    let way = /^(?:delay|postpone)$/.test(verb) ? 'later' : '';
    const named = head => head.replace(MOVE_VERB, '').trim().replace(/^(back|off|out|up|forward|ahead)(?: (?=(?:it|this|that|the)\b)|$)|(?:^| )(back|off|out|up|forward|ahead)$/, (m, a, b) => {
      if (/^(?:push|put)$/.test(verb) && /^(?:back|off|out)$/.test(a || b)) way = 'later';
      else way ||= 'unclear';
      return '';
    }).trim();
    const words = text => text.split(' ').filter(Boolean);
    const one = /^(?:it|this|that|them|these|(?:this|the) planting)(?= |$)/;
    const answer = (what, rest = {}) => ({ kind: 'move', raw, verb, what, ...rest });
    // ½, 1.5 and 5/3 lose their marks as words, so they are never read as a number or a day.
    const plain = !odd(raw) && !/(?:^|\s)[-–]\d|\d[.:/]\d|\d,\d{3}\b/.test(raw);
    const meant = what => !OTHER_WORK.test(what) && (verb || !what || one.test(what) || /\d$/.test(what));
    const settled = what => !words(what.replace(one, '')).length || !words(what.replace(one, '')).every(w => LOOSE.test(w) || TIME.test(w));
    if (plain) {
      for (const [i, re] of FAR.entries()) {
        const m = re.exec(t);
        if (!m) continue;
        const [n, unit, side] = i ? [m[3], m[4], m[2]] : [m[2], m[3], m[4]], what = named(m[1]);
        if (!meant(what) || !(verb || side || reply)) return null;
        if (!settled(what)) break;
        const later = side ? side === 'later' : way === 'later';
        if (!side && !later) return answer(what);
        if (side && way && (way !== 'later' || !later)) return answer(what);
        return answer(what, { by: (/^an?$/.test(n) ? 1 : (numberWords[n] ?? Number(n))) * (unit === 'week' ? 7 : 1) * (later ? 1 : -1) });
      }
      for (const [i, re] of ON_DAY.entries()) {
        const m = re.exec(t);
        if (!m) continue;
        const what = named(m[1]);
        if (!meant(what)) return null;
        if (!settled(what)) break;
        if (!(m[2] || reply || verb === 'make')) return null;
        const [month, date] = i ? [m[4], m[3]] : [m[3], m[4]];
        const day = i === 2 ? dateOf('on ' + m[3]) : planDay(m[5] || A.planYear(), MONTHS.indexOf(month.slice(0, 3)) + 1, date);
        return answer(what, day && day !== 'invalid' ? { day } : {});
      }
    }
    // What is left settles no day. Outside a reply only a verb of moving makes it a request.
    if (!(verb && verb !== 'make' && verb !== 'put') && !reply) return null;
    const all = words(said.replace(one, '')), from = one.test(said) ? 0 : all.findIndex(w => /^(?:to|by|for|until|till|around|about|some|next|early|late|mid)$/.test(w) || TIME.test(w));
    const what = one.test(said) ? 'it' : all.slice(0, from < 0 ? all.length : from).join(' '), tail = from < 0 ? [] : all.slice(from);
    if (OTHER_WORK.test(what) || !(tail.some(w => TIME.test(w)) || (!plain && tail.length) || (what === 'it' && tail.every(w => LOOSE.test(w) && !/^(?:to|in|on)$/.test(w))))) return null;
    const lost = tail.filter(w => !LOOSE.test(w) && !TIME.test(w)).slice(0, 3).join(' ');
    return answer(what, lost ? { lost } : {});
  }
  const shortDay = d => (E.validDate(d) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() === A.planYear() ? {} : { year: 'numeric' }) }) : '');
  /** Why a planting isn't moved by words, and where it is changed instead; null where it can be moved. */
  function staysPut(p, r, eng = A.state.engine) {
    const stop = (heading, hint, page = 'map') => ({ heading, hint, page });
    if (p.liveTray || eng.isPool(r.b)) return stop('Live trays follow weekly demand', ...(A.feature('nursery') ? ['Change it under Live trays, in the Nursery.', 'trays'] : ['']));
    if (p.run && A.runs().some(run => run.id === p.run.id)) return stop('It is one of a succession', 'Move it under Successions, in Other Ways To Plan, where the rest can follow.', 'succession');
    // What is recorded is history: the last thing that was done is the one that stands in the way.
    const picked = A.harvestEntries().filter(x => x.plantingId === p.id).map(x => x.date).sort()[0];
    if (picked) return stop(`It was picked ${shortDay(E.s2d(picked))}`, 'Its dates stay while a harvest is recorded on it.');
    const did = W.ORDER.filter(kind => S.doneDate(p, kind === 'out' ? 'flip' : kind)).at(-1);
    if (did) return stop(`It was ${W.DID[did]} ${shortDay(E.s2d(S.doneDate(p, did === 'out' ? 'flip' : did)))}`, 'A recorded day stays as it is. Correct it on the planting’s card.');
    if (eng.failedOn(p)) return stop(`It was marked failed ${shortDay(eng.failedOn(p))}`, 'Take that off on the planting’s card first.');
    if (p.established === true) return stop('It is already in the ground', 'Change its dates on the planting’s card.');
    if (LRFRails.fixed(eng, { p }) === 'recorded' || p.harvestComplete || p.outcome || p.workflow?.outcome) return stop('Work is recorded on it', 'Change its dates on the planting’s card.');
    const here = eng.plantingsIn(p.bedId).filter(q => q !== p), stand = eng.standKey(p);
    if (stand && here.some(q => eng.standKey(q) === stand)) return stop('It is one stand over several seasons', 'Change its dates on the planting’s card.');
    const group = p.bedLayout?.groupId, beside = group && here.find(q => q.bedLayout?.groupId === group && eng.calc(q)?.field <= r.last && eng.calc(q)?.last >= r.field);
    if (beside) return stop(`It shares the bed with ${eng.variety(beside.varietyId)?.name || eng.crop(beside.cropId).name}`, 'Move each one on its own card, so that they stay together.');
    const crates = eng.sharedCrates(p), other = crates && eng.planting(crates.ids.find(id => id !== p.id));
    if (other) return stop(`It shares its crates with ${eng.variety(other.varietyId)?.name || eng.crop(other.cropId).name}`, 'Move each one on its own card, so that they stay together.');
    return null;
  }
  /** One planting on another day, in its own bed. The preview and the move are the planner's own, with nothing else swapped or pushed. */
  function move(d) {
    if (!farm().pages.some(p => p.id === 'map')) return held('Map is unavailable.');
    const eng = A.state.engine;
    if (d.among && !d.plant)
      return ask(
        'Which planting?',
        d.among.map(id => eng.calc(eng.planting(id))).filter(Boolean).map(x => ({
          field: 'plant', value: x.planting.id, label: eng.variety(x.planting.varietyId)?.name || x.c.name, detail: x.c.name + ' · ' + planted(x)
        })),
        '',
        'plant'
      );
    if (d.lost) return held(`I didn’t follow “${d.lost}”, so nothing is offered. Say it without that, such as “move it to May 3”.`);
    const p = eng.planting(d.plant), r = p && eng.calc(p), was = shortDay(r?.field);
    if (!r) return held('That planting isn’t in the plan now.');
    const stays = staysPut(p, r, eng);
    if (stays) return stays;
    if (d.by == null && !d.day) return ask('Which day?', [], `It goes in ${was}. Say a day, such as May 3, or how far, such as a week later.`, 'day');
    const wanted = d.day ? E.s2d(d.day) : E.addDays(r.field, d.by);
    if (E.d2s(wanted) === E.d2s(r.field)) return { heading: `It goes in ${was} already` };
    const blocked = (why, heading = 'It does not fit there') => ({ heading, hint: why, say: `${heading.replace('does not', 'doesn’t')}. ${why}` });
    const aim = { bedId: p.bedId, date: E.addDays(E.s2d(p.date), E.dayDiff(wanted, r.field)), noSwap: true }, seen = A.preview({ plantingId: p.id }, aim);
    if (!['ok', 'partial'].includes(seen.state)) return blocked(seen.text);
    // The plan as the move would leave it: the same judgment the save goes through, so the days shown are the days it gets.
    const next = A.judge([{ before: p, after: seen.p }], { ask: true }), q = next.engine?.planting(p.id), to = q && next.engine.calc(q);
    if (next.refused) return blocked(next.refused);
    if (!to || E.d2s(to.field) !== E.d2s(wanted)) return blocked('Move it on the planting’s card.', 'That day can’t be set here');
    const by = E.dayDiff(to.field, r.field), far = Math.abs(by), weeks = far % 7 === 0, n = weeks ? far / 7 : far;
    const change = (label, a, b) => (a === b ? null : [label, `${a || 'none'} → ${b || 'none'}`]);
    const unit = eng.capUnit(r.b), size = x => `${UI.num(x.physicalLength, 1)} ${unit}`, start = (e, x, o) => (e.isSoilBed(x.b) ? `${UI.num(e.footprint(o, x)?.a0 || 0, 1)} ft` : '');
    const first = x => x.sow || x.field, gone = E.d2s(first(to)) < A.today() && E.d2s(first(r)) >= A.today();
    const iso = x => ['sow', 'field', 'first', 'last'].map(k => (E.validDate(x[k]) ? E.d2s(x[k]) : ''));
    const rows = [
      ['Goes in', `${was} → ${shortDay(to.field)}`],
      ...(E.validDate(r.first) || E.validDate(to.first) ? [['First picking', `${shortDay(r.first)} → ${shortDay(to.first)}`], ['Last picking', `${shortDay(r.last)} → ${shortDay(to.last)}`]] : []),
      change('Size', size(r), size(to)),
      change('Starts at', start(eng, r, p), start(next.engine, to, q)),
      change('Plants', UI.num(r.plants || 0), UI.num(to.plants || 0)),
    ].filter(Boolean);
    return action(
      `${n} ${weeks ? 'week' : 'day'}${n === 1 ? '' : 's'} ${by > 0 ? 'later' : 'earlier'}`,
      rows,
      () => A.place({ plantingId: p.id }, aim.bedId, aim.date, { noSwap: true }),
      () => {
        const now = A.state.engine.planting(p.id), x = now && A.state.engine.calc(now);
        return !!x && now.bedId === p.bedId && iso(x).join() === iso(to).join() && x.plants === to.plants;
      },
      'map',
      {
        key: JSON.stringify([p.id, iso(r), iso(to)]),
        move: { from: r, to },
        warning: [gone ? (to.sow ? `It would have to be sown ${shortDay(to.sow)}, which has gone by.` : 'That day has gone by.') : '', ...next.engine.dateWarnings(q, to).map(w => UI.plainDays(w.t))].filter(Boolean).join('\n'),
      }
    );
  }
  // ── a harvest that was recorded wrong ──
  const NUMBER = `\\d+(?:\\.\\d+)?|${Object.keys(numberWords).join('|')}`, UNIT = Object.keys(units).filter(u => !/^(?:seeds?|g|grams?)$/.test(u)).join('|');
  const RIGHT = `(?<n>${NUMBER})(?: ?(?<unit>${UNIT}))?(?<c> (?:of )?culls?)?`, WRONG = `(?:and )?not (?<n2>${NUMBER})(?: ?(?<unit2>${UNIT}))?(?: (?:of )?culls?)?`;
  // How a grower puts an amount right: what it is about, the amount it should be, and perhaps the one that stands.
  const PUT_RIGHT = [
    `(?<what>.+?) (?:was|were|should be|should have been|should say|weighed)(?: actually| really| only)? ${RIGHT}(?: ${WRONG})?`,
    `(?:change|correct|fix|set|edit|update) (?<what>.+?) to ${RIGHT}(?: ${WRONG})?`,
    `make (?<what>.+?) ${RIGHT}(?: ${WRONG})?`,
    `(?:(?:i|we) )?(?:picked|harvested) ${RIGHT}(?: of)? (?<what>.+?) ${WRONG}`,
  ].map(form => new RegExp(`^${form}$`));
  const LAST_ONE = /^(?:it|this|that|(?:that|the last|my last) one)$/;
  const PICKED_DAY = / (?:(?:from|on|for) )?(today|this morning|yesterday|(?:mon|tues|wednes|thurs|fri|satur|sun)day)(?: (?:morning|afternoon|evening))?(?= )/g;
  /**
   * What was said about a harvest on record that is wrong, or null where that isn't what was said. `qty` is what it should be, `was` what it
   * says now, where that was said, and `culls` that both are its culls. `date`: the day it was picked, where that was said. `what`: the other
   * words, which name it; '' is the one saved last.
   */
  function amending(raw) {
    const said = String(raw ?? '');
    if (odd(said) || said.includes('?') || !['', 'harvest'].includes(verb(said))) return null;
    let t = ' ' + said.toLowerCase().replace(/[’']s\b/g, '').replace(/[’'"“”]/g, '').replace(/[^a-z0-9.]+/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
    const days = [...t.matchAll(PICKED_DAY)].map(m => m[1]);
    if (days.length > 1) return null;
    t = t.replace(PICKED_DAY, '').trim().replace(/^(?:hey )?scout /, '').replace(/^(?:(?:can|could|would|will) you )?(?:please )?/, '').replace(/^(?:(?:no|sorry|oops|actually|wait) )+/, '').replace(/ please$/, '');
    const m = PUT_RIGHT.map(form => form.exec(t)?.groups).find(Boolean);
    if (!m) return null;
    const count = n => (n == null ? null : (numberWords[n] ?? Number(n))), culls = !!m.c || / culls?$/.test(m.what);
    const what = m.what.replace(/ culls?$/, '').trim();
    return { kind: 'amend', raw: said, what: LAST_ONE.test(what) ? '' : what, qty: count(m.n), unit: units[m.unit] || '', was: count(m.n2), wasUnit: units[m.unit2] || '', culls, date: days.length ? (days[0] === 'this morning' ? A.today() : dateOf(days[0], true)) : '' };
  }
  const NOT_NAMES = new Set('the my that this last of from in at for harvest harvests pick picking picked amount'.split(' '));
  /** The harvests on record that these words name: every word has to belong to it, so that none is skipped. "The harvest" alone names each. */
  function recordedAs(what) {
    const eng = A.seenEngine(), sh = A.shows(eng);
    const words = singular(what).split(' ').filter(w => w && !NOT_NAMES.has(w));
    return A.harvestEntries().filter(x => {
      const p = eng.planting(x.plantingId);
      if (p && !sh.planting(p)) return false;
      const names = new Set(singular([x.name, eng.crop(x.cropId || p?.cropId)?.name, eng.variety(p?.varietyId)?.name, x.space, 'bed'].filter(Boolean).join(' ')).split(' '));
      return words.every(w => names.has(w));
    });
  }
  /** Is this about a harvest on record? A sentence of the same shape about anything else is left to the rest of Scout. */
  const isAmend = (d, last) => !!d && (d.what ? recordedAs(d.what).length > 0 || /\b(?:harvest|pick|picking)\b/.test(d.what) : A.harvestEntries().some(x => x.id === last));
  /** The amount of one harvest put right, in its place, shown before and after. */
  function amend(d) {
    if (!farm().pages.some(p => p.id === 'harvest')) return held('Harvest recording is unavailable.');
    const key = d.culls ? 'culls' : 'marketable', all = d.entry || !d.what ? A.harvestEntries().filter(x => x.id === (d.entry || d.last)) : recordedAs(d.what);
    const onDay = d.date ? all.filter(x => x.date === d.date) : all, fits = d.entry || d.was == null ? onDay : onDay.filter(x => (x[key] || 0) === d.was);
    const newest = fits.map(x => x.date).sort().at(-1), list = fits.filter(x => x.date === newest);
    const amountOf = (x, n) => `${UI.num(n, 3)} ${LRFForecast.unitWord(n, x.unit) || (n === 1 ? 'piece' : 'pieces')}`;
    const place = x => String(x.space || '').replace(' · ', ' ');
    if (!list.length) return held(!all.length ? 'No harvest of that is recorded.' : !onDay.length ? `None of that is recorded for ${dateLabel(d.date)}.` : `None of them says ${d.was}. The last one is ${all.map(x => x).sort((a, b) => a.date.localeCompare(b.date)).map(x => `${amountOf(x, x[key] || 0)}, ${dateLabel(x.date)}`).at(-1)}.`);
    if (list.length > 1) return ask('Which harvest?', list.slice(-10).map(x => ({ field: 'entry', value: x.id, label: amountOf(x, x.marketable || 0) + (x.culls ? `, ${amountOf(x, x.culls)} culls` : ''), detail: `${x.name}, ${place(x)}` })), '', 'entry');
    const [x] = list, sameUnit = unit => !unit || unit === x.unit || (unit === 'each' && x.unit === 'head');
    if (!sameUnit(d.unit) || !sameUnit(d.wasUnit)) return held(`That one is recorded in ${LRFForecast.unitWord(2, x.unit) || x.unit}.`);
    if (LRFForecast.counted(x.unit) && !Number.isSafeInteger(d.qty)) return held('Use a whole number for that one.');
    if ((x[key] || 0) === d.qty) return held(`It says ${amountOf(x, d.qty)} already.`);
    const input = { marketable: x.marketable || 0, culls: x.culls || 0, [key]: d.qty };
    if (!(input.marketable + input.culls > 0)) return held('Nothing was picked? Then take it back under Record a harvest.');
    return action(
      `${x.name}, ${place(x)}`,
      [[d.culls ? 'Culls' : 'Picked', `${amountOf(x, x[key] || 0)} → ${amountOf(x, d.qty)}`]],
      () => ({ refused: A.correctHarvest(x, input) }),
      () => A.harvestEntries().some(e => e.id === x.id && (e[key] || 0) === d.qty),
      'harvest',
      { key: JSON.stringify([x.id, input]), amend: { id: x.id, name: x.name, where: place(x), day: x.date, from: amountOf(x, x[key] || 0), to: amountOf(x, d.qty), culls: d.culls } }
    );
  }
  function plan(d, selected) {
    if (d.reject) return held(d.reject);
    if (d.kind !== 'date' && A.isSample()) return held('Start or open your own plan to record changes.');
    if (
      d.kind !== 'date' &&
      (A.windowState() ||
        A.state.unreadable ||
        !A.state.ready ||
        (!A.syncInfo()?.itself && (A.joined()?.rows?.some(row => !row.used) || A.joined()?.twice)) ||
        A.syncInfo()?.status === 'conflict')
    )
      return held('Resolve the open plan or sync warning before editing.');
    if (d.kind === 'count' && A.stockBlock()) return held(A.stockBlock());
    try {
      if (d.kind === 'planting') return planting(d, selected);
      if (d.kind === 'move') return move(d);
      if (d.kind === 'amend') return amend(d);
      if (d.kind === 'count') return count(d);
      if (d.kind === 'harvest') return harvest(d, selected);
      if (d.kind === 'job') return job(d, selected);
      if (['done', 'delay', 'skipTask', 'taskNote'].includes(d.kind)) return tasks(d);
      if (d.kind === 'date') {
        if (!d.date || !farm().date(d.date)) return ask('Which date?', [], 'Try tomorrow or 2027-07-05.', 'date');
        return { navigate: () => A.setDate(E.s2d(d.date)) };
      }
      return held('Choose an action from the planner.');
    } catch (e) {
      return held(e.message || 'Review this in the planner.');
    }
  }
  function revise(d, reply, info) {
    if (d.kind === 'move' && !info.choices?.length) {
      const said = moving(reply, true), day = said && !said.lost && (!said.what || said.what === 'it') && (said.by != null || said.day || info.slot === 'day');
      return day ? { ...d, raw: reply, by: said.by, day: said.day } : null;
    }
    const t = norm(reply).replace(/^(?:actually|i meant|make it|change it to|no) /, '');
    const input = reply.trim().replace(/^(?:actually|i meant|make it|change it to|no)[,:]?\s+/i, '');
    const a = amount(input);
    if (d.kind === 'amend' && !info.choices?.length) {
      // a bare amount is read as "make it" that amount
      const said = amending(reply) || amending(`make it ${input}`);
      return said && !said.what && !said.date && !said.culls && said.was == null ? { ...d, qty: said.qty, unit: said.unit || d.unit } : null;
    }
    if (
      ['count', 'harvest'].includes(d.kind) &&
      !a.invalid &&
      a.qty != null &&
      /^(\d+(?:\.\d+)?|[a-z]+)\s*(?:lb|lbs|pounds?|seeds?|grams?|g|bunches|each|heads?|pints?|quarts?)\.?$/i.test(input)
    )
      return { ...d, ...a, invalid: false };
    if (
      !d.invalid &&
      !info.choices?.length &&
      ['count', 'harvest'].includes(d.kind) &&
      d.unit &&
      /^\d+(\.\d+)?$/.test(input) &&
      a.qty == null
    )
      return { ...d, qty: Number(input), invalid: false };
    if (odd(reply) || /\b(?:never|dont|not|didnt|or|except|ignore|cancel)\b/.test(norm(reply))) return null;
    if (info.choices?.length && !/\b(?:not|never|dont|no|or|except)\b/.test(norm(reply))) {
      const n = numberWords[t] || Number(t);
      const picks = info.choices.filter(c => norm(c.label) === t);
      const chosen = Number.isInteger(n) ? info.choices[n - 1] : picks.length === 1 ? picks[0] : null;
      if (chosen) return { ...d, [chosen.field]: chosen.value };
      if (info.slot === 'garden' && !unread(input, 'reply')) {
        const hit = gardenMatch(input, A.state.engine.plan.gardens);
        const byShort = hit.gardens.length === 1 ? info.choices.find(c => c.value === hit.gardens[0].name) : null;
        if (byShort) return { ...d, [byShort.field]: byShort.value };
      }
    }
    if (info.slot === 'text') return { ...d, text: reply.trim() };
    const date = dateOf(input, isDone(d.kind));
    if (
      (info.slot === 'date' || ['done', 'delay', 'job', 'harvest'].includes(d.kind)) &&
      date &&
      date !== 'invalid' &&
      /^(?:today|tomorrow|yesterday|\d{4}-\d\d-\d\d|(?:mon|tues|wednes|thurs|fri|satur|sun)day)$/i.test(input)
    )
      return { ...d, date, offset: 0 };
    if (['pick', 'crop', 'variety'].includes(info.slot) && unread(input, 'reply')) return null;
    if (info.slot === 'pick' && !/\bbed\b/.test(t)) return { ...d, crop: input };
    if (['bed', 'pick', 'garden'].includes(info.slot) || (/\bbed \d+\b/.test(t) && ['harvest', 'job', 'planting'].includes(d.kind))) {
      if (unread(input, 'reply')) return null;
      const loc = bedFrom({ raw: input, query: t }, null);
      if (loc.id) return { ...d, bed: loc.id, pick: null, plant: null };
    }
    if (['crop', 'variety', 'lot'].includes(info.slot) && input.length <= 100) return { ...d, [info.slot]: input };
    return null;
  }
  return { parse, plan, revise, verb, norm, told, dateOf, moving, amending, isAmend, staysPut };
})();
