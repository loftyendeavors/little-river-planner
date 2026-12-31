// Google's token address, stood in for: `google.people` holds { code: claims }, and every other address is fetched as before.
export function fakeGoogle(google) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url) !== 'https://oauth2.googleapis.com/token') return real(url, init);
    if (google.down) throw new TypeError('no answer');
    const sent = Object.fromEntries(new URLSearchParams(init.body)), claims = google.people[sent.code];
    google.asked.push(sent);
    if (!claims || sent.client_secret !== google.secret || sent.redirect_uri !== 'https://planner.farmerjosh.com/') return Response.json({ error: 'invalid_grant' }, { status: 400 });
    delete google.people[sent.code];   // a code is good once
    const part = o => Buffer.from(JSON.stringify(o)).toString('base64url');
    return Response.json({ id_token: `${part({ alg: 'RS256' })}.${part(claims)}.signed` });
  };
  return () => { globalThis.fetch = real; };
}
