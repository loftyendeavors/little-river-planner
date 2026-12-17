// What Cloudflare's runtime refuses and Node does not, for the tests of the Workers: a stand-in `fetch` goes through here, so that a
// call the live service could never make fails in the test too (the irrigation clocks were never read for want of this).
// Seen in workerd 1.20261210.1, Dec 17, 2026.
export const likeCloudflare = fetchIt => async (address, init = {}) => {
  if (init.redirect !== undefined && !['follow', 'manual'].includes(init.redirect)) throw new TypeError('Invalid redirect value. Use "follow" or "manual".');
  return fetchIt(address, init);
};
