# The chef's page of a chef link

Each restaurant's private link opens this page. On arrival, until it is finished, **the interview**: one simple card a crop type in Vegetables, Flowers and Microgreens (Interested, Not interested, Decide later), a large photo, the crop's varieties as tiles to heart (a preference, never an amount). Then **the Harvest Calendar**, Season and Month only: tapping a crop opens its varieties under its row; in Month, tapping week figures raises one bar at the foot to ask for an amount, never above the plan's figure and never below the crop's minimum. One **Review & send** holds every request until it is sent. Drawings: `docs/design/chef-link-round-9-before-after-2026-12-18.html` (the card) and `chef-link-round-9-calendar-simpler-2026-12-18.html` (the calendar), on `design/chef-link-round-1` (#714). Product rules: `docs/PRODUCT.md`, "Restaurants and chefs".

It is an app of its own, not part of the planner: React (`src/app.tsx`, `src/store.ts`) and one stylesheet on DESIGN.md's scale (`src/chef.css`), bundled by esbuild into `dist/`, served by its own Cloudflare Worker, **`lrf-chef-link`** (`worker.js`, `wrangler.jsonc`), which holds no farm data but the sample. Cloudflare builds it from this repository (Workers Builds; production branch `chef-link/stage-1` while it is iterated, watch paths `chef/*` and `js/chefsnap.js`: a push is a deploy). Addresses: `/sample` (the fixture), `/r/<token>` (a restaurant's link, from stage 2).

## Shared photos

The planner and the chef link use the same R2 bucket, `lrf-chef-photos`. Only the public photo routes allow cross-origin reads from the planner at `https://loftyendeavors.github.io`. Never replace a grower’s own picture with a catalog thumbnail.

Read `/photos/index.json` for the files actually present. Each entry in `photos[id]` gives the width and height in pixels. Prefer `/photos/<id>-640.jpg` for a thumbnail and `/photos/<id>-1280.jpg` for a large card. If the named size is absent, use `/photos/<id>-original` when the index lists `original`. Keep the original proportions, respect supplier marks and limit the displayed size to the source pixels. A missing photo stays blank.

`fixture/photos.txt` holds Johnny’s image paths and approved full URLs for other suppliers. Each full URL has checked dimensions, format, byte count and SHA-256. Only those exact bytes can enter the bucket. A changed file needs another visual check. Keep unapproved files in `fixture/photos-pending.txt`. A new or changed image needs a fresh id to avoid replacing a cached object.

After deployment, run `node chef/fill-photos.cjs` to fetch the missing entries once through the Worker and verify the index. It reads only public photo routes. For local checks, pass `http://127.0.0.1:8787` as the argument. Test the storage rules with `node tests/chef_photos_test.cjs` after installing chef dependencies.

## Stage 1 (this branch, fixture data only)

- `../js/chefsnap.js`: the snapshot contract. Only what a chef may see survives `clean`; `audit` names what is wrong. Tested by `tests/chefsnap_test.cjs`.
- `fixture/wicked-oyster.json`: built by `fixture/make-fixture.cjs` from the owner's live plan as read on Dec 18, 2026 (`fixture/plan-2026-12-18.txt`): Wicked Oyster's 40% share at list prices, marked `sample`.
- Answers, hearts and requests are kept on the phone, per restaurant (`src/store.ts`). Nothing is sent anywhere; a sample-only preview shows what the farm would receive.

```
cd chef && npm ci && npm run build && node build-page.cjs     # dist/
npx wrangler@4.173.1 dev -c chef/wrangler.jsonc              # from the repository root; the page at http://127.0.0.1:8787/sample/
python3 tests/chef_local_photos.py <node_modules with wrangler>   # stand-in photos in the local bucket, for the checks
python3 tests/chef_link_check.py http://127.0.0.1:8787/sample/    # the walk and the measured pass at 320, 390, 768 and 1440 px
```

## Next stages (each waits for the owner's word where it goes live)

2. The real snapshot: built by the farm from the forecast at list prices and the restaurant's share (#711), published to the link and read back by token (#712), with `farm.phone` for "Text Joshua". Requests leave the page as one batch per send.
3. The farm side: requests and suggestions reach the planner's inbox (#731), decided in Successions; links made on Forecast's Accounts card (#713). One short email per batch.

