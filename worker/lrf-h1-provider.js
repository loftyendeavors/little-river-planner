/* Hydrawise read provider for H1.
 *
 * This is deliberately the only file that knows Hydrawise's unpublished GraphQL shape. It exposes
 * two query-only operations to the collector: listZones() and runsBetween(from, through). There is
 * no generic request method and no mutation document. The provider remains inactive until its four
 * HYDRAWISE_* secrets/variables are present on the collector Worker.
 */
const TOKEN_URL = 'https://app.hydrawise.com/api/v2/oauth/access-token';
const GRAPH_URL = 'https://app.hydrawise.com/api/v2/graph';

export const HYDRAWISE_QUERIES = Object.freeze({
  zones: `query CollectorZones {
    me { controllers { id name zones { id name number { value label } } } }
  }`,
  runs: `query CollectorRuns($controllerId: Int!, $from: Int!, $until: Int!) {
    controller(controllerId: $controllerId) {
      reports { watering(from: $from, until: $until) {
        runEvent {
          id zone { id name number { value label } }
          reportedStartTime { timestamp value timeZone { name offset } }
          reportedEndTime { timestamp value }
          reportedDuration reportedStatus { value label }
          reportedWaterUsage { value unit }
          reportedStopReason { finishedNormally description }
        }
      } }
    }
  }`,
});

export class ProviderError extends Error {
  constructor(code, message, retryAfter = 0) { super(message); this.name = 'ProviderError'; this.code = code; this.retryAfter = retryAfter; }
}

const retrySeconds = response => {
  const raw = response.headers.get('retry-after') || '';
  if (/^\d+$/.test(raw)) return Math.max(1, Math.min(86400, Number(raw)));
  const at = Date.parse(raw);
  return Number.isFinite(at) ? Math.max(1, Math.min(86400, Math.ceil((at - Date.now()) / 1000))) : 1800;
};
async function json(response, label) {
  if (response.status === 429) throw new ProviderError('rate_limited', label + ' was rate limited.', retrySeconds(response));
  if (response.status === 401 || response.status === 403) throw new ProviderError('credentials', label + ' was not authorized.');
  if (!response.ok) throw new ProviderError('request', label + ' failed with HTTP ' + response.status + '.');
  const size = Number(response.headers.get('content-length') || 0);
  if (size > 4 * 1024 * 1024) throw new ProviderError('response', label + ' returned too much data.');
  let value;
  try { value = await response.json(); } catch (_) { throw new ProviderError('response', label + ' did not return JSON.'); }
  return value;
}
const required = (env, key) => {
  const value = typeof env?.[key] === 'string' ? env[key].trim() : '';
  if (!value) throw new ProviderError('inactive', 'The Hydrawise provider is not active.');
  return value;
};
const seconds = stamp => Math.floor(new Date(stamp).getTime() / 1000);
const iso = value => {
  const n = Number(value);
  const date = new Date(n * 1000);
  return n > 0 && Number.isFinite(+date) ? date.toISOString() : null;
};
const controllerZones = data => Array.isArray(data?.me?.controllers) ? data.me.controllers : [];

export function createHydrawiseProvider(env, fetcher = fetch) {
  let bearer = '', controllers = null;
  async function token() {
    if (bearer) return bearer;
    const form = new URLSearchParams({
      grant_type: 'password', scope: 'all',
      client_id: required(env, 'HYDRAWISE_CLIENT_ID'), client_secret: required(env, 'HYDRAWISE_CLIENT_SECRET'),
      username: required(env, 'HYDRAWISE_USERNAME'), password: required(env, 'HYDRAWISE_PASSWORD'),
    });
    const out = await json(await fetcher(TOKEN_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form }), 'Hydrawise sign-in');
    if (!out?.access_token || !out?.token_type) throw new ProviderError('credentials', 'Hydrawise sign-in returned no token.');
    bearer = out.token_type + ' ' + out.access_token;
    return bearer;
  }
  async function query(document, variables = {}) {
    if (/\bmutation\b/i.test(document)) throw new ProviderError('mutation', 'The collector refuses Hydrawise mutations.');
    const response = await fetcher(GRAPH_URL, { method: 'POST', headers: { authorization: await token(), 'content-type': 'application/json' }, body: JSON.stringify({ query: document, variables }) });
    const out = await json(response, 'Hydrawise read');
    if (Array.isArray(out?.errors) && out.errors.length) throw new ProviderError('response', 'Hydrawise rejected a read query.');
    if (!out?.data) throw new ProviderError('response', 'Hydrawise returned no read data.');
    return out.data;
  }
  async function listZones() {
    const data = await query(HYDRAWISE_QUERIES.zones);
    controllers = controllerZones(data);
    return controllers.flatMap(controller => (controller.zones || []).map(zone => ({
      controller: String(controller.id), controllerName: String(controller.name || ''),
      providerZoneId: String(zone.id), station: Number(zone.number?.value), name: String(zone.name || zone.number?.label || ''),
    }))).filter(zone => zone.controller && Number.isInteger(zone.station) && zone.station > 0);
  }
  async function runsBetween(from, through) {
    if (!controllers) await listZones();
    const out = [];
    for (const controller of controllers) {
      const data = await query(HYDRAWISE_QUERIES.runs, { controllerId: Number(controller.id), from: seconds(from), until: seconds(through) });
      for (const entry of data?.controller?.reports?.watering || []) {
        const run = entry?.runEvent, startedAt = iso(run?.reportedStartTime?.timestamp);
        if (!run?.id || !startedAt || !run.zone?.number || !(Number(run.reportedDuration) >= 0)) continue;
        const water = run.reportedWaterUsage, gallons = water && /^(gal|gallon|gallons)$/i.test(String(water.unit || '')) && Number.isFinite(Number(water.value)) ? Number(water.value) : null;
        out.push({
          providerId: String(run.id), controller: String(controller.id), controllerName: String(controller.name || ''),
          providerZoneId: String(run.zone.id), station: Number(run.zone.number.value), zoneName: String(run.zone.name || run.zone.number.label || ''),
          startedAt, startedText: String(run.reportedStartTime.value || ''), timeZone: String(run.reportedStartTime.timeZone?.name || ''),
          offsetMinutes: Number(run.reportedStartTime.timeZone?.offset) || 0, endedAt: iso(run.reportedEndTime?.timestamp),
          durationMinutes: Number(run.reportedDuration) / 60, status: run.reportedStopReason?.finishedNormally === false ? 'Interrupted' : 'Completed',
          meteredGallons: gallons, reportedWater: water && Number.isFinite(Number(water.value)) ? { value: Number(water.value), unit: String(water.unit || '') } : null,
        });
      }
    }
    return out;
  }
  return Object.freeze({ listZones, runsBetween });
}

