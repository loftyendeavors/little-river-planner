/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Scout navigation. Resolve a request against the routes the planner offers now.
   A suggestion is a route ID, never a URL, selector, function or instruction to run. */
(function (root) {
  'use strict';
  const aliases = [
    ['action:record-harvest', /^(?:record|log|enter|add|weigh) (?:a |my |the |today s )?(?:harvest|pick|picking|what i picked|what we picked)$/],
    ['action:recorded-harvest', /^(?:harvest (?:log|history|records?)|past harvests|recorded harvests?|what (?:we|i) (?:picked|harvested))$/],
    ['action:buyer-demand', /^(?:(?:chef|restaurant|buyer|customer|weekly buyer) (?:requests?|demand|orders?)|what (?:the )?(?:chefs|restaurants|buyers) (?:want|need))$/],
    ['action:list-to-send', /^(?:chef (?:list|sheet|availability|planning sheet)|availability (?:list|sheet))$/],
    ['action:seed-stock', /^(?:seeds? (?:stock|inventory|on hand)|inventory|what seeds? (?:we|i) have)$/],
    ['action:order-sheet', /^(?:seed orders?|seed order sheet|seeds? to (?:order|buy)|what seeds? (?:we|i) need to (?:order|buy))$/],
    ['view:map', /^(?:farm|bed|field|garden) (?:map|layout)$/],
    ['view:timeline', /^(?:season|planting|crop) (?:timeline|calendar|schedule)$/],
    ['view:openings', /^(?:bed openings|(?:empty|available|open|free) beds|gaps|space to plant)$/],
    ['view:harvest', /^(?:(?:revenue|harvest|yield|sales|weekly|season) (?:forecast|projections?)|projected revenue)$/],
    ['view:assume', /^(?:crop (?:library|settings|data)|row spacing|plant spacing|days to maturity|crop prices)$/],
    ['view:water', /^(?:water and feed|irrigation(?: schedule)?|watering|fertility|fertilizer)$/],
    ['view:climate', /^(?:greenhouse (?:climate|temperatures?|conditions)|climate controls?|greenhouses)$/],
    ['nursery:week', /^(?:nursery week|bench space|benches|nursery benches)$/],
    ['nursery:live', /^(?:live trays|live tray demand)$/],
    ['nursery:supplies', /^(?:nursery supplies|supplies|pots and trays|tray supplies)$/],
    ['action:tour', /^(?:around(?: the (?:planner|app))?|(?:(?:give me|take) )?(?:a |the )?tour(?: of the (?:planner|app))?|how (?:does )?(?:this|the planner) works?)$/],
    ['nursery:setup', /^(?:(?:nursery|bench) set ?up|bench layout)$/]
  ];

  function request(text) {
    const raw = text.trim().replace(/^(?:hey\s+)?scout(?:[,:]?\s+|[,:]?$)/i, '')
      .replace(/[.?!]+$/, '').replace(/,?\s+please$/i, '').trim();
    // Keep punctuation and accents intact for the planner's own farm-name search.
    const query = raw.replace(/^(?:please\s+)?(?:(?:could|can|would) you\s+)?(?:please\s+)?/i, '')
      .replace(/^(?:take me to|bring me to|navigate to|go to|open(?! beds?$)|pull up|show me|find|where (?:do|can) i|where to|i (?:want|need) to)\s+(?:(?:my|the)\s+)?/i, '')
      .replace(/\s+(?:page|screen|tab)$/i, '');
    const planted = /^(?:where (?:did (?:i|we) plant|(?:am i|are we) growing)|plantings of)\s+(.+)$/i.exec(query) ||
      /^(.+?)\s+on (?:the )?map$/i.exec(query);
    if (planted) return { query: planted[1], onMap: true };
    const crop = /^(?:crop data|row spacing|plant spacing|days to maturity|price|yield) for (.+)$/i.exec(query);
    if (crop) return { query: crop[1], crop: true };
    const key = query.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    // The page itself belongs in Recent. Only a request for work should set a day or list.
    if (key === 'tasks') return { query };
    if (/^(?:go back|back|previous page|back to where i was)$/.test(key)) return { query, id: 'back' };
    const task = key.replace(/^(?:what (?:do (?:i|we) (?:need|have) to do|should (?:i|we) do|s on (?:my|the) list)|walk me through (?:my day|today))\b/, 'tasks')
      .replace(/\b(?:today|tomorrow|week) s\b/g, word => word.slice(0, -2))
      .replace(/\bfor\b/g, '').replace(/\s+/g, ' ').trim();
    const scope = task.match(/\b(field|nursery)\b/)?.[0] || 'all';
    const when = task.match(/\b(today|tomorrow|this week|next week)\b/)?.[0] || 'today';
    const rest = task.replace(when, '').replace(scope, '').replace(/\s+/g, ' ').trim();
    if (/^(?:tasks?|jobs?|work|chores|to do list)$/.test(rest) || (!rest && task.includes(when))) {
      return { query, id: 'tasks:' + when.replace(' ', '-') + ':' + scope };
    }
    const hit = aliases.find(([, pattern]) => pattern.test(key));
    return { query, id: hit?.[0] };
  }

  // Use a model only if it is already available. A missing model, an invalid response
  // and a cancelled request all leave the regular search in charge.
  async function suggest(model, text, routes, signal) {
    let session;
    try {
      if (!model || !routes.length || !text.trim() || text.length > 300) return null;
      const options = {
        expectedInputs: [{ type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }]
      };
      if (await model.availability(options) !== 'available' || signal.aborted) return null;
      session = await model.create({ ...options, signal });
      if (signal.aborted) return null;
      const menu = routes.map(({ id, name, detail }) => [id, name, detail]);
      const responseConstraint = {
        type: 'object', properties: { id: { type: 'string', enum: ['none', ...routes.map(r => r.id)] } },
        required: ['id'], additionalProperties: false
      };
      const prompt = [
        'Choose one destination in a farm planner for the request. Return only JSON with an id.',
        'Use "none" if unsure, ambiguous, unrelated or asked to change data or operate equipment.',
        'Menu ' + JSON.stringify(menu), 'Request ' + JSON.stringify(text)
      ].join('\n');
      const reply = await session.prompt(prompt, { responseConstraint, signal });
      const result = JSON.parse(reply);
      if (signal.aborted || !result || Object.keys(result).length !== 1) return null;
      return routes.some(r => r.id === result.id) ? result.id : null;
    } catch (_) {
      return null;
    } finally {
      if (session) session.destroy();
    }
  }

  const api = { request, suggest };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFRiverNav = api;
})(typeof window === 'undefined' ? globalThis : window);
