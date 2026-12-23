/* One round of turns to Scout's live AI, run in the planner's own page (signed in as the owner), for tests/scout_live.py.
   Paste this, then:  await scoutTurns({ "<id>": { text, today, reads }, … })
   It sends the same request the bar sends and nothing else. The sign-in stays in the page: it is used, never returned.
   Each turn is one of the day's sixty calls. */
globalThis.scoutTurns = async turns => {
  const s = LRFApp.linkService(), out = {};
  if (!s) return { error: 'This page is not signed in to a service with Scout’s AI.' };
  for (const [id, body] of Object.entries(turns)) {
    const from = performance.now();
    try {
      const res = await fetch(s.base + '/river', {
        method: 'POST', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
        headers: { Authorization: 'Bearer ' + s.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
      });
      const data = await res.json();
      out[id] = { ...(res.ok ? data : { status: res.status, why: data.why }), ms: Math.round(performance.now() - from) };
      if (res.status === 429) break;
    } catch (e) { out[id] = { status: 0 }; }
  }
  return out;
};
