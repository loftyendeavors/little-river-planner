# Room for the plan in the browser (#575)

Measured design note against `main` at `8b88d88ba170c3766edd7327b986cd2f61db7a05` (Dec 20, 2026) in Chrome `158.0.8127.36` and Node `22.23.5`. No app code changes here.

**Owner's decision already in force (Dec 17, 2026, #601):** waterings are kept for multiple seasons in a separate Cloudflare D1 database (`lrf-history`), not pruned and discarded from history. Once `#601` Step 3 lands, the plan keeps only weekly bed totals, the last ~30 days in full, and unsent offline runs.

**Work already merged since the Dec 16 study:**
- **#592** (Step 1 of #575): `writeDevice()` rolls back `lrf-next:plan-n` (`uncount`) when `localStorage` throws `QuotaExceededError`, `lastChange().stored` reads `false` so the UI stops reporting "Saved" on a refused write, and the near-full warning copy no longer contradicts itself above 2.5M chars (`js/store.js:878–908`, `js/appsave.js:1056`).
- **#597** and **#646** (Steps 2–3 of #575): every successful `localStorage` save is mirrored into an IndexedDB database of its own (`lrf-next-plan`, store `plan`, key `current` holding `{ n, text, savedAt }`), and `loadDevice()` recovers from `lrf-next-plan` on start-up when `localStorage` is missing, unreadable, or behind (`js/store.js:257–875`).
- **#601 Steps 1–2**: the sync service writes each closed clock run into D1 (`lrf-history`) beside its monthly file, and the planner copies the plan's waterings, tank refills and soil meters' days there. Step 3 (plan pruning) is not built yet.

**Bottom line:** `localStorage` (`lrf-next:plan`) is still the primary write path and still throws `QuotaExceededError` **before** `mirrorDevice()` writes to `lrf-next-plan`. Even **after** `#601` Step 3 moves historical waterings out of the plan, one busy season of walks (including `#883`), QuickBooks sales, recorded harvests, chef buyer demand, and 30 days of recent waterings grows the owner's plan from its Dec 10 measured baseline (`1.37M` chars) to **~2.94M–5.08M chars**. That **still breaks Safari on iPhone (~2.5M–2.62M chars `localStorage` ceiling) in mid-season** — the exact phone he carries on the weekly walk and field harvest. Promoting `lrf-next-plan` IndexedDB from recovery mirror to primary working copy is therefore still required, alongside completing `#601` Steps 1–3 so `JSON.stringify` stays fast on phones.

---

## 1. Current plan size and what each part weighs

### 1.1 Owner's live plan anchor (read-only record) and made-up farm baseline

The remote build environment that wrote this note has no local copy of the owner's Dec 20 backup file and holds no Cloud Sync passphrase (`AGENTS.md` §7; see §5 for the one-command local check to refresh the Dec 20 column). The last directly measured read-only live-plan total on his Chrome page is the `#330` Dec 10 measurement (before walks, waterings, sales, harvests, and chef demand):

| Plan | Total working JSON (chars) | `seedInventory` | Rest of plan (`plantings`, `varieties`, `beds`, etc.) | Gzipped bytes |
|---|---:|---:|---:|---:|
| **Owner's live plan (Dec 10, pre-#330)** | `1,753,565` (88% of `ROOM`) | `743,246` (129 lots, 265 raw log lines = `533,134`) | `1,010,319` | — |
| **Owner's live plan (Dec 10, post-#330)** | **`1,366,748`** (68% of `ROOM`) | `356,429` (129 lots = `210,112`, 265 slimmed log lines = `146,317`) | `1,010,319` | — |
| **Made-up farm (`tests/farm`, `main` `8b88d88`)** | **`386,890`** (19% of `ROOM`) | `56,226` (52 lots = `41,383`, 52 slimmed log = `11,113`, 4 receipts = `3,624`) | `330,664` | `39,696` (10.3%) |

The owner's Dec 10 baseline is **3.53×** the made-up farm (`1,366,748 / 386,890`) before season operational logs start.

**Made-up farm (`tests/farm`) exact unpacked working-copy breakdown on `main` (`8b88d88`):**
Measured via `IO.unpack(plan.json)` + `SL.slimLog(inventory.json)` (what `js/store.js` serializes to `localStorage['lrf-next:plan']`; `tests/farm/data/backup-plan.json` + slimmed inventory is `413,911` chars because backup files retain `planningSource`):

| Part of plan | Value chars | Key + value chars | Share | Records |
|---|---:|---:|---:|---|
| `plantings` | `229,260` | `229,272` | 59.3% | 623 plantings (~368 chars/planting) |
| `varieties` | `58,390` | `58,402` | 15.1% | 147 varieties (~397 chars/variety) |
| `seedInventory` | `56,210` | `56,226` | 14.5% | 52 lots (~796/lot) + 52 slimmed adjustments (~214/adj) + 4 `importReceipts` (`3,624`) |
| `beds` | `22,500` | `22,507` | 5.8% | 125 growing spaces (~180/bed) |
| `crops` | `6,784` | `6,792` | 1.8% | 25 crops |
| `gardens` | `5,951` | `5,961` | 1.5% | 17 gardens |
| `nursery` | `3,611` | `3,621` | 0.9% | 3 keys |
| `settings` | `1,459` | `1,470` | 0.4% | 31 keys |
| `liveTrayPlans` | `1,259` | `1,275` | 0.3% | 1 demand plan |
| 8 small top-level keys (`containers`, `customers`, `planningPreferences`, `cropUnits`, `map`, `lrfNext`, `salesMix`, `v`) | `1,256` | `1,346` | 0.3% | — |
| Outer `{}` + 16 commas | — | `18` | 0.0% | — |
| **Sum** | — | **`386,890`** | **100.0%** | Exact: `386,872 + 18 = 386,890` |

**Already outside `localStorage` (stored in IndexedDB):**
- `lrf-next` (`blobs` store): `thumbs.json` = `200,437` chars (129 thumbs on `tests/farm`; larger with full farm variety + walk photos); `farm-map.jpg` = `121,496` bytes raw (`161,996` chars base64); `attic` (variety page captures and non-core backup keys).
- `lrf-next-plan` (`plan` store, `#597`/`#646`): 1 copy of the working JSON string (`~1×` plan size).
- `lrf-next-kept` (`plan` store, `js/kept.js`): 1 copy of the last-synced cloud plan (`~1×` plan size).
- `lrf-next-snaps` (`meta` + `text` stores, `js/snapshots.js`): up to **20 automatic snapshots** (uncompressed text), **5 newest + up to 24 hourly `join` snapshots** (gzipped via `CompressionStream` at ~5%–10% of raw size), plus **unlimited named snapshots** (uncompressed text).

**Sibling `localStorage` keys sharing the exact same 5 MiB origin quota:**
- `lrf-next:sync` (`js/sync.js:108`): holds URL, token, sync stamp, and the full **`thumbBase`** hash map (`~5,023` chars at 147 thumbs; `~12,866` chars at 400 thumbs).
- `lrf-next:plan-n`, `lrf-next:device`, `lrf-next:folder-wrote`, UI prefs: ~`1,000–2,000` chars.

---

### 1.2 Per-season growth derived from current `main` (`8b88d88`) record shapes

Every figure below was measured by invoking the current modules on `main` (`js/walklog.js`, `js/advicelog.js`, `js/sales.js`, `js/waterfeed.js`, `js/hydrawise.js`, `js/equipment.js`, `js/seedlib.js`, `js/orders.js`) rather than estimating.

#### A. Weekly farm walks + advice log (`lrfNext.waterFeed.walks`, `tasks`, `weeks`), including `#883`

Measured across **30 weekly walks × 3 houses** (`g-house-a` 5 plantings, `g-house-b` 5, `g-tunnel` 6 = 16 plantings, 90 house-walks), with 2 soil spots/walk, drain checks, 45 problems, 180 job replies, step timings, 60 walk tasks, and **`#883` records** (72 clear leak checks, 18 found+repaired leaks with linked auto-tasks, 36 triggered warm-week midday turgor checks with meter-band snapshots, and 6 `notALeak` dismissals):

| Component | Per-record size (chars) | 1 marked plant/planting | 2 marked plants/planting |
|---|---:|---:|---:|
| `walks.plants` (480 or 960 plant readings) | ~183 / reading | `87,930` | `175,770` |
| `walks.soil` (180 bed+spot squeezes) | ~123 / reading | `22,230` | `22,230` |
| `walks.drain` (90 checks; occasional bag checks are smaller) | `75` / check | `6,750` | `6,750` |
| `walks.problems` (45 findings) | ~161 / finding | `7,245` | `7,245` |
| `walks.jobs` (180 replies) | ~112 / reply | `20,250` | `20,250` |
| `walks.steps` (486 step timings incl. `leaks` + `turgor`) | ~61 / step | `29,592` | `29,592` |
| **`walks.leaks` (`#883`)**: 72 clear checks (`93`) + 18 found/fixed (`242`) | `93` / `242` | `11,172` | `11,172` |
| **`walks.turgor` (`#883`)**: 36 warm-week midday checks w/ meter snapshot | `174` / check | `6,720` | `6,720` |
| Walk wrapper keys (`gardenId`, `date`, sub-map headers) | ~128 / walk | `11,533` | `11,533` |
| **`walks` subtotal** | — | **`203,422`** | **`291,262`** |
| `tasks` (60 walk tasks + 18 `#883` leak tasks at `264` chars each) | ~287 / task | `22,385` | `22,385` |
| `weeks` weekly decisions (`read`, `call`, `intent`, 2 changes, 3 Houses readbacks, 6 `#883` `notALeak` dismissals at `117` chars) | ~1,017 / house-week | `91,565` | `91,565` |
| **Subtotal: 30 walks + weekly advice (with `#883`)** | — | **`317,372`** | **`405,302`** |
| Optional daily watering advice + 4 status links (`weeks.*.days`, 630 house-days) | `520` / house-day | `+327,780` | `+327,780` |
| **Total walks + weekly + daily advice** | — | **`645,152`** | **`733,082`** |

*Note on `#883`:* Drip-leak tracking, linked leak repair tasks, midday turgor checks, and `notALeak` dismissals are compact — roughly **`+23,300` chars/season** total across 3 houses (about 5.7% of the walk+weekly budget).

#### B. Chef links, chef orders (Dec 19–20 merges `#711`–`#895`), harvest entries, and buyer demand

- **Chef orders and chef links add `0` chars to `plan.json` / `localStorage`.** Verified in `js/orders.js`, `js/cheflinks.js:2`, and `worker/lrf-plan-sync.js:1144–1169`: orders live in the `env.ORDERS` Worker service (`POST /orders`), published restaurant sheets and tokens live under `chef/links/` in R2, and unreviewed chef submissions live under `/chef/requests` in R2.
- **What enters `plan.json` from chef and Orders-tab workflows:**
  - `lrfNext.harvestEntries` (field harvests recorded via Tasks or `js/orders.js` `savePick` → `app.recordHarvest`): **`177` chars/entry**.
    - 1,000 picks/season: **`178,001` chars**
    - 2,400 picks/season (e.g., 40 crops × 30 wks × 2 picks/wk): **`427,201` chars**
  - `lrfNext.buyerDemand` (approved chef requests in Forecast's inbox): **`198` chars/entry**.
    - 500 rows/season: **`100,251` chars**
    - 1,500 rows/season (e.g., 3 accounts × 25 crops × 20 wks): **`300,751` chars**
  - `customers[]` (shares and per-crop prices): **~`2,000–5,000` chars** total.
  - **Combined chef/orders plan impact:** **`~280,000–730,000` chars/season**.

#### C. QuickBooks sales records (`lrfNext.sales` + `lrfNext.saleItems`, `js/sales.js`)

Measured via `LRFSales.read` with 3% voided marks (`~156` chars/mark, `~325–400` chars/live line; average **`318` chars/record** on `tests/farm` IDs, up to `~348` chars with longer real QuickBooks IDs/names) plus 51 `saleItems` (`4,173` chars):
- 1,500 lines (~50/wk × 30 wks): **`480,930` chars** (`~526K` with longer names)
- 3,000 lines (~100/wk × 30 wks): **`957,714` chars** (`~1.05M` with longer names)
- 5,000 lines (~100/wk × 50 wks): **`1,594,788` chars** (`~1.74M` with longer names)

#### D. Waterings and soil-probe daily summaries (`lrfNext.waterFeed.reports` + `soilDays`)

Measured on `main` (`8b88d88`) via `W.run`, `HW.report`, `W.refill`, and `Q.dayRecord`:
- Plain typed `W.run`: **`359` chars**
- Hydrawise `HW.report` + drip-tape `flow` (4 beds): **`639` chars**
- Hydrawise `HW.report` + `flow` + `feed` recipe snapshot: **`848` chars** (`865` chars as map entry; up to `~1,024` chars on 8-bed zones)
- Tank refill (`W.refill`): **`444` chars**
- `soilDays` daily probe summary (`Q.dayRecord`): **`294–451` chars** value, **`397–637` chars** as map entry (the JSON-array `id`, 88–180 chars, is stored twice: as the map key and as `.id`). Note the owner's Dec 19 decision (`docs/PRODUCT.md`): **a WH52 soil meter in every garden** (~12+ probes, not just 4 in House A), tripling `soilDays` volume.

**Key code finding:** Today (`8b88d88`), nothing in `js/waterfeed.js`, `js/hydrawise.js`, or `js/equipment.js` prunes `reports` or `soilDays`.

| Waterings regime (12 zones, 8 fertigated; 4 → 12 WH52 probes) | `reports` | `soilDays` (4 / 12 probes) | Total in plan |
|---|---:|---:|---:|
| **Post-#601 Step 3 (last 30 days kept)**, 1 run/day (360 runs + 10 refills) | `~315K` | `~50K–76K` / `~150K–230K` | **`~365K–545K`** |
| **Post-#601 Step 3 (last 30 days kept)**, 4× pulse on 8 house/bag zones (1,080 runs + 10 refills) | `~950K–1.11M` | `~50K–76K` / `~150K–230K` | **`~1.00M–1.34M`** |
| **Today (unpruned 210 days, before #601 Step 3)**, 1 run/day (2,520 runs + 70 refills) | `~2.2M–2.47M` | `~335K–535K` / `~1.0M–1.6M` | **`~2.5M–4.1M`** |
| **Today (unpruned 210 days, before #601 Step 3)**, 4× pulse (7,560 runs + 70 refills) | `~6.6M–7.75M` | `~335K–535K` / `~1.0M–1.6M` | **`~6.9M–9.4M`** |

#### E. 250 plantings with recorded season work + seed log draws

- `plantings[]` work (500 `done` stamps, 35 delays, 50 task notes, 11 fails): **`+20,507` chars** (`82` chars/planting).
- Slimmed `seedInventory.adjustments` (`148` chars/sow draw): 177 sow draws = **`+26,373` chars** (300–500 full-season draws + counts = **`+45K–75K` chars**).

#### F. IndexedDB snapshot and auxiliary footprint (outside `localStorage`)

At a `3.5M`-char mid-season plan (`~5.2%` gzip ratio; measured `1,879,847` raw → `97,264` bytes gzipped on `main`):
- `lrf-next-snaps`: 20 uncompressed auto snapshots (`~70 MB`) + 10 uncompressed named snapshots (`~35 MB`) + 29 gzipped `join` snapshots (`~5.3 MB`) ≈ **`~110 MB`**
- `lrf-next-plan` (working mirror) + `lrf-next-kept` (sync base): `2 × 3.5 MB` ≈ **`7 MB`**
- `lrf-next` blobs (thumbs + farm map): **`~0.5–3 MB`**
- **Total IndexedDB footprint:** **`~118–120 MB`** (~1.2% of Chrome's 10 GiB quota; <0.2% of a 128 GB iPhone's 60% origin quota).

---

## 2. Browser real limits, when the owner hits them, and what fails first

### 2.1 Measured limits in Chrome `158.0.8127.36` and documented Safari / phone limits

| Store | Chrome (measured `158.0.8127.36`) | Chrome on Android (docs) | Safari / iOS on iPhone (docs) |
|---|---|---|---|
| **`localStorage` per origin** | Exact ceiling: **`5,242,880` UTF-16 code units** (`5,242,867` chars for `'lrf-next:plan'`, identical for ASCII, Latin-1, and BMP; sibling keys subtract 1:1) | Same Blink 5 MiB / 5,242,880 UTF-16 code units per origin | [WHATWG Storage](https://storage.spec.whatwg.org/) / [MDN Storage quotas](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria): **5 MiB per origin**; engines counting 2-byte UTF-16 code units against a 5 MiB byte budget stop at **`~2.5M–2.62M` chars** (basis of `ROOM = 2,000,000` in `js/store.js:38–41`) |
| **IndexedDB per origin** | `navigator.storage.estimate()` reports **`10,737,418,240` bytes (10 GiB)** in this VM | [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria): up to **60% of total disk space** per origin (80% across all origins) | [WebKit Storage Policy](https://webkit.org/blog/14403/updates-to-storage-policy/) (Safari 17+, iOS 17+): up to **60% of total disk** per origin for Safari and Home Screen Web Apps (15% in embedded WKWebView), no prompts, supports `estimate()` and `persist()` |
| **Eviction on phone** | Best-effort unless `persist()` granted (`js/app.js` calls `navigator.storage.persist()`) | Same; low-disk LRU eviction | [WebKit Tracking Prevention](https://webkit.org/tracking-prevention/): **7-day cap** on all script-writable storage (`localStorage`, IDB, Cache) in Safari without interaction — **Home Screen Web Apps are exempt**. Eviction is whole-origin, so IDB adds no eviction risk over `localStorage`. |
| **Tab close / `pagehide`** | Sync `localStorage.setItem`: **10/10** on close/reload/navigate; async IDB `put` in `pagehide`: **0/10** on reload/navigate (Dec 16 measurement) | Same async `pagehide` truncation risk when backgrounded | [MDN Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB#warning_about_browser_shutdown): async IDB transactions started on shutdown/backgrounding can abort before commit |
| **Cloud Sync Worker** | `worker/lrf-plan-sync.js:75`: `LIMITS.plan = 8 MiB` **gzipped** (~`150+ MB` raw JSON at ~5% gzip ratio) — not a bottleneck | Same | Same |

### 2.2 Season projection starting from the owner's Dec 10 baseline (`1.37M` chars)

| Season profile (baseline `1.37M` + planting work `0.06M`) | Walks + advice (w/ `#883`) | Harvests + buyer demand | QuickBooks sales | Waterings + `soilDays` | **End-of-season plan** | **Hits Safari iPhone (`~2.5M–2.62M`)?** | **Hits Chrome (`5.24M`)?** |
|---|---:|---:|---:|---:|---:|---|---|
| **Light season, post-#601 Step 3** (1-plant walks, 1k harvests, 500 demand, 1.5k sales, 30d 1× waterings) | `0.32M` | `0.28M` | `0.48M` | `0.37M` | **`~2.88M`** | **Yes — ~week 22 (August)** | No (warns >2.0M) |
| **Full season, post-#601 Step 3** (2-plant + daily advice, 2.4k harvests, 1.5k demand, 3k sales, 30d 4× pulse + 12 WH52s) | `0.73M` | `0.73M` | `0.96M` | `1.34M` | **`~5.19M`** | **Yes — ~week 10 (late May / June)** | **At the edge (~week 30)** |
| **Today before #601 Step 3**, 1×/day waterings (210d unpruned, 12 WH52s, moderate walks/sales/harvests) | `0.41M` | `0.45M` | `0.48M` | `3.50M` | **`~6.27M`** | **Yes — ~week 7–8 (May)** | **Yes — ~week 23 (August)** |
| **Today before #601 Step 3**, 4× pulse greenhouse waterings (210d unpruned) | `0.73M` | `0.73M` | `0.96M` | `8.50M` | **`~12.35M`** | **Yes — ~week 4 (April)** | **Yes — ~week 11 (June)** |

### 2.3 What fails first and how it shows to the owner today (`main` `8b88d88`)

Observed live in Chrome `158.0.8127.36` running `main` (`8b88d88`):

1. **First silent failure (near the ceiling): `localStorage['lrf-next:sync']`.** Because sibling keys share the 5 MiB origin quota, once the plan pins `localStorage` near capacity, writes to `lrf-next:sync` (5–13 KB with `thumbBase`) throw `QuotaExceededError`. `js/sync.js:108` catches and swallows it (`catch (_) { /* the session still syncs */ }`), so Cloud Sync can silently fail to persist `base`, `key`, `n`, `stored: false`, or renewed auth tokens across a reload.
2. **Warning above `ROOM = 2,000,000` chars (measured at `2,630,785` chars):** `#saveState` remains green (`Saved on this device`), `lrf-next-plan` mirrors cleanly (`n = 3`), and once per session a toast appears with a **`Backup`** button:
   > *"This browser may be close to full: the plan takes 2.6 million characters, and some browsers keep no more than about 2.5 million. Download a backup, then keep the plan in a folder or in the cloud."*
3. **Hard failure on the first write crossing the `localStorage` ceiling (Safari iPhone `~2.5M–2.62M` first; Chrome `5,242,880`):**
   - `localStorage.setItem('lrf-next:plan', text)` throws `QuotaExceededError` in `js/store.js:901`.
   - `#592`'s fixes work as designed: `lrf-next:plan-n` rolls back (`lsN` stayed `"3"`), `LRFApp.lastChange().stored` is `false` (no false "Saved"), `#saveState` turns red (`data-state="error"`) showing **`Browser full · not saved · click to retry`**, and once per session a toast fires with the `FULL` message and **`Backup`** button.
   - **Why `lrf-next-plan` does NOT save him today:** `writeDevice()` throws on line 901 **before** calling `mirrorDevice(count, text)` on line 910. Both `localStorage` and `lrf-next-plan` stay frozen at the pre-overflow save (`n = 3`, `2,630,785` chars), even while Chrome has 10 GiB of unused IndexedDB quota.
   - **On reload:** every edit made after the ceiling vanishes silently (in the live run, `weeklyOverplanting: 7%` reverted to `6%`) and `#saveState` turns green **`Saved on this device`** again.

---

## 3. Recommended order of work

| Order | What moves and where | When | Why | Engineering cost & risk |
|---|---|---|---|---|
| **1 (Highest priority)** | **Promote `lrf-next-plan` IndexedDB (`js/store.js`) from recovery mirror to primary working copy**, with synchronous `localStorage['lrf-next:plan-spill']` fallback only for `pagehide` + rollback sentinel `{"lrfMoved":"indexeddb"}` in `lrf-next:plan` | **Now — before mid-season (before May)** | Even after `#601` Step 3, one season reaches `2.9M–5.2M` chars and breaks Safari on iPhone (`~2.5M–2.62M`). `#597` + `#646` already built `lrf-next-plan`, its save-count protocol, and recovery UI. Lifts the hard storage wall from 2.5M/5.24M to gigabytes across Chrome and Safari 17+. | **1 T3 PR** (`js/store.js`, `js/appsave.js`, `tests/store_test.cjs`, `tests/two_windows_check.py`, `tests/storage_room_check.py`, faults). Must keep `handOver()` awaiting in-flight IDB flush before releasing Web Lock, keep synchronous `pagehide` spill (0/10 pure-IDB `pagehide` reload survival), switch warning from fixed `2M` chars to `navigator.storage.estimate()` (>80% or <50 MiB free), and keep downgrade sentinel safe. Zero plan-shape or sync wire change. |
| **2 (Parallel / next)** | **Finish `#601` Steps 1–3**: land D1 `lrf-history` (PR #630), move typed waterings/refills/`soilDays` to D1 (Step 2), then prune `lrfNext.waterFeed.reports` and `soilDays` in the plan to weekly bed totals + last 30 days + unsent runs (Step 3) | **Before summer greenhouse pulse watering & 12-garden WH52 rollout** | IndexedDB stops the hard crash, not `JSON.stringify` latency (`135 ms` at `10.8M` chars on desktop, 3–5× slower on an older phone) or multi-season snapshot bloat. Also delivers the owner's Dec 17 goal of multi-season watering history across years. | **3 T3 PRs** (Step 1 already drafted in PR #630 + Cloudflare D1 creation; Step 2 Worker + offline queue; Step 3 plan pruning gated on read-back count proof + full backup export carrying history). |
| **3 (Soon after Move 1)** | **Move `thumbBase` out of `localStorage['lrf-next:sync']` into IndexedDB (`js/kept.js` / `lrf-next`) and stop silently swallowing `QuotaExceededError` in `js/sync.js:108`** | **After Move 1 (or with next sync batch)** | Keeps `localStorage` under ~2 KB even with 400+ variety and walk photos, and ensures sync stamp/token persistence failures are surfaced rather than dropped. | **Small T3 PR** (`js/sync.js`, `js/kept.js`, `tools/sync_client_test.mjs`). |
| **4 (Later — Season 2+)** | **(a) Gzip automatic and named snapshots in `js/snapshots.js`** (same `{ gz }` format `join` snapshots already use); **(b) Archive prior-season `sales`, `walks`, and `weeks` out of the active plan into D1** if multi-year plans stay in one file | **Season 2 (2028) or if phone `JSON.stringify` exceeds ~80 ms** | One season of sales (`0.5M–1.0M`), walks (`0.4M–0.7M`), and harvests/demand (`0.3M–0.7M`) fits comfortably in IndexedDB and uses ~1.2%–3% of Cloud Sync's 8 MiB gzipped limit. Gzipping auto/named snapshots cuts ~110 MB of IDB disk to ~6 MB with ~10 lines of code and zero format break (`unpacked()` already decodes `{ gz }`). | **(a)** Small T2/T3 PR in `js/snapshots.js` + `snaps_test.cjs`. **(b)** Medium T3 + Worker migration; no urgency before 2027 season ends. |

### Note on alternatives weighed and rejected
- **Warn earlier only (`ROOM` lowered):** delays surprise, prevents nothing — Safari iPhone still stops saving mid-season.
- **Pack JSON (`gzip` + base64) inside `localStorage`:** shrinks `3.68M` chars to `~254K` chars, but `CompressionStream` is asynchronous so `pagehide` flushes fail **0/10** times on reload/navigate-away, while adding `85–225 ms` per save and still leaving the 5 MiB ceiling intact.
- **Keep `localStorage` primary and only rely on `#601`:** fails Safari on iPhone mid-season (`~2.88M–5.19M` vs `~2.5M–2.62M` wall) even after old waterings leave the plan.

---

## 4. What could not be verified

1. **Owner's live plan size on Dec 20, 2026:** This remote VM has no copy of the owner's live backup file and no sync passphrase (`AGENTS.md` §7). All baseline real-plan figures come from the `#330` Dec 10 read-only measurement (`1,366,748` chars), and all post-Dec 10 record weights were freshly measured from current `main` (`8b88d88`) code. To measure a live backup JSON locally in one read-only command:
   ```sh
   node -e 'const f=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const t=JSON.stringify(f);console.log("total",t.length);Object.entries(f).map(([k,v])=>[k,JSON.stringify(v).length]).sort((a,b)=>b[1]-a[1]).slice(0,12).forEach(([k,n])=>console.log(k,n));if(f.lrfNext)Object.entries(f.lrfNext).map(([k,v])=>["lrfNext."+k,JSON.stringify(v).length]).sort((a,b)=>b[1]-a[1]).forEach(([k,n])=>console.log(k,n));' /path/to/backup.json
   ```
2. **Real iOS Safari and Android Chrome devices:** This Linux VM has desktop Chrome `158.0.8127.36` only. Safari iOS `localStorage` (`~2.5M–2.62M` UTF-16 code units under a 5 MiB byte budget), Safari 17+ 60% disk IndexedDB quota, 7-day ITP eviction vs Home Screen Web App exemption, and iOS backgrounding `pagehide` behavior are cited from WebKit, WHATWG, and MDN primary documentation rather than measured on Apple hardware.
3. **Mobile CPU `JSON.stringify` latency:** Desktop VM timings (`45 ms` at `3.68M`, `135 ms` at `10.8M`) are faster than a mid-range phone; on-device phone profiling should accompany Move 1 and Move 2.
