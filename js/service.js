/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The signed-in call to the farm's sync service, for a screen that reads something the service passes on: the irrigation
 * controllers (/hw, js/waterview.js) and the greenhouse readings (/houses, js/climateview.js). The address and the browser's own
 * token come from App.linkService(); the passphrase is never handed to a screen. Nothing is kept here.
 */
(function (root) {
  'use strict';
  const TIMEOUT = 25000;
  const service = () => (root.LRFApp && root.LRFApp.linkService ? root.LRFApp.linkService() : null);
  /** Which sign-in this browser has: a screen that holds answers drops them when this changes. Empty when signed out. */
  const signIn = () => {
    const s = service();
    return s ? s.base + '\0' + s.key : '';
  };
  /**
   * Ask the service. A body makes it a POST. what: the thing reached for, as the sentences name it ("the controllers").
   * wait: how long it may take, in ms, where that is longer than most.
   * A failure is an Error in words for the page; its status is the service's, or undefined when nothing answered.
   */
  async function ask(path, { body, what = 'the controllers', wait = TIMEOUT } = {}) {
    const s = service();
    if (!s) throw Object.assign(Error(`Sign in to Cloud sync to reach ${what}.`), { signin: true });
    const headers = { authorization: 'Bearer ' + s.key };
    if (body) headers['content-type'] = 'application/json';
    let res;
    try {
      res = await fetch(s.base + path, {
        method: body ? 'POST' : 'GET',
        cache: 'no-store',
        signal: AbortSignal.timeout(wait),
        body: body ? JSON.stringify(body) : undefined,
        headers
      });
    } catch {
      throw Error('The sync service could not be reached.');
    }
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (res.ok) return data || {};
    const signin = data?.error === 'signin';
    const why = signin ? `Sign in to Cloud sync again to reach ${what}.` : data?.error || 'The sync service did not answer.';
    throw Object.assign(Error(why), { status: res.status, signin });
  }
  root.LRFService = { service, signIn, ask };
})(typeof window !== 'undefined' ? window : globalThis);
