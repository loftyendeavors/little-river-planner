# The chef's page of a chef link

Each restaurant's private link opens this page: a guided first visit (one photo card a crop: Interested, Not interested, Decide later), then that restaurant's season (Season, Month, Week, Day), requests for more, less or none on named weeks, and one approval of the net changes. Design: ChatGPT ("Astra") from the round 5 brief, refined with Perplexity Computer; `handoff/` holds its notes. Product rules: `docs/PRODUCT.md`, "Restaurants and chefs".

It is an app of its own, not part of the planner: React, bundled by esbuild into `dist/`, served by its own Cloudflare Worker, **`lrf-chef-link`** (`worker.js`, `wrangler.jsonc`), which holds no farm data but the sample. Cloudflare builds it from this repository (Workers Builds; production branch `chef-link/stage-1` while it is iterated, watch paths `chef/*` and `js/chefsnap.js`). Addresses: `/sample` (the fixture), `/r/<token>` (a restaurant's link, from stage 2). The planner's side (Accounts, the Successions demand review) is planner code.

## Stage 1 (this branch, fixture data only)

- `../js/chefsnap.js`: the snapshot contract. Only what a chef may see survives `clean`; `audit` names what is wrong. Tested by `tests/chefsnap_test.cjs`.
- `fixture/wicked-oyster.json`: Astra's Wicked Oyster sample in that contract, marked `sample`. **Not the owner's plan.** Its figures are unchecked (for one, every long crop runs to Dec 27, past the heated houses' Nov 25 last picking).
- Setup choices are kept on the phone, per restaurant (`src/store.ts`). Requests, approvals and the farm inbox live only in the page: nothing is sent.

```
cd chef && npm ci && npm run build && node build-page.cjs     # dist/ (serve it: python3 -m http.server -d dist)
node build-page.cjs --inline                                  # dist/chef-link-preview.html, one file
python3 ../tests/chef_link_check.py http://127.0.0.1:8000/   # the phone walk at 390 and 320 px
```

## Next stages (each waits for the owner's word where it goes live)

2. The real snapshot: built by the farm from the forecast at list prices and the restaurant's share (#711), published to the link and read back by token (#712). Requests leave the page with real Mondays, one batch id per approval.
3. The farm side: requests and suggestions reach the planner; a demand review in Successions compares restaurants against supply and stages, never applies, succession changes through the existing "Plan the shortfall" path into `lrfNext.buyerDemand`. One short email per approved batch.
