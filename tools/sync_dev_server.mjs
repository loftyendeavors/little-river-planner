// The sync Worker's own code served on this computer, with a bucket held in memory: for trying cloud sync and for the
// browser tests, with no Cloudflare account. Nothing is kept once it stops.
//   node tools/sync_dev_server.mjs [port] [passphrase]
// With LRF_SYNC_DEV=1 a test may reach behind the service: POST /__dev { add: seconds to move its clock, key: a new
// passphrase, itself: 1 or 0, whether the farm at the root saves itself, mail: true or false, whether codes are mailed, google: { code: what Google says of whoever brings it }, wipe: true to empty the bucket } answers with the clock's offset and the names of what is stored, and the last mail.
import http from 'node:http';
import worker from '../worker/lrf-plan-sync.js';
import { fakeBucket } from './fake_r2.mjs';
import { fakeMail } from './fake_mail.mjs';
import { fakeGoogle } from './fake_google.mjs';

const port = +(process.argv[2] || 8791), key = process.argv[3] || 'dev passphrase';
const { bucket, store } = fakeBucket(), env = { PLAN: bucket, SYNC_KEY: key, ...(process.env.SYNC_FARMS ? { SYNC_FARMS: process.env.SYNC_FARMS } : {}), ...(process.env.CHEF_ORIGIN ? { CHEF_ORIGIN: process.env.CHEF_ORIGIN } : {}) };
const mail = Object.assign([], { key: 'dev mail key' });
fakeMail(mail);
const google = { people: {}, asked: [], secret: 'dev google secret' };
fakeGoogle(google);
let skew = 0;
const realNow = Date.now.bind(Date);
Date.now = () => realNow() + skew * 1000;

http.createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const bodyBytes = Buffer.concat(chunks);
  if (process.env.LRF_SYNC_DEV === '1' && req.url === '/__dev') {
    try {
      const ask = JSON.parse(bodyBytes.toString() || '{}');
      skew += +ask.add || 0;
      if (typeof ask.key === 'string') env.SYNC_KEY = ask.key;
      if (typeof ask.farms === 'string') env.SYNC_FARMS = ask.farms;
      else if (ask.farms && typeof ask.farms === 'object') env.SYNC_FARMS = JSON.stringify(ask.farms);
      if ('chefOrigin' in ask) {
        if (ask.chefOrigin == null || ask.chefOrigin === '') delete env.CHEF_ORIGIN;
        else env.CHEF_ORIGIN = String(ask.chefOrigin);
      }
      if ('itself' in ask) env.OWN_FARM_SAVES_ITSELF = String(ask.itself);
      if ('mail' in ask) Object.assign(env, { SIGNIN_OPEN: ask.mail ? '1' : '0', SIGNIN_FROM: 'code@farm.example', RESEND_KEY: mail.key });
      if (ask.google) {
        Object.assign(env, { GOOGLE_CLIENT: 'dev.apps.googleusercontent.com', GOOGLE_SECRET: google.secret });
        Object.assign(google.people, ask.google);
      }
      if (ask.wipe) store.clear();
    } catch (_) { /* nothing asked */ }
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ skew, keys: [...store.keys()].sort(), mail: mail.at(-1) || null })); return;
  }
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) if (typeof value === 'string') headers.set(name, value);
  // What a chef's page sends comes to the service from the chef Worker, by a name no browser can reach: /__chef/chef/s/<link>/batches stands in for it.
  const fromChef = process.env.LRF_SYNC_DEV === '1' && req.url.startsWith('/__chef/');
  if (fromChef) headers.delete('origin');
  const request = new Request(fromChef ? `http://sync${req.url.slice('/__chef'.length)}` : `http://127.0.0.1:${port}${req.url}`, { method: req.method, headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : bodyBytes });
  const response = await worker.fetch(request, env);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(port, '127.0.0.1', () => console.log(`sync service on http://127.0.0.1:${port}`));
