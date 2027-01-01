# Private harvest calendars

A grower creates a link for one restaurant and season in Forecast. Treat the complete link as private. Never include links, farm records, real request bodies or credentials in issues, screenshots or test fixtures.

## What reaches a chef

The saved commercial forecast determines which products, varieties, dates, amounts, units and prices the restaurant can see. The chef page reads the published sheet through its own Worker and the plan sync service. It checks on open, on return to the page, when the connection comes back and every 30 seconds while visible. It applies updates between edits. If the sheet is temporarily unavailable, the page shows a waiting message or labels the last successful harvest. A missing or withdrawn link closes the calendar.

### Likely weeks

The farm can promise a crop some weeks ahead (`ahead` on the crop). The sheet then lists the later harvest weeks in `likely` and gives them no amount: the true figure is never in the page. The service adds a week's amount when its date comes, so the page reads `likely` and never works it out from the device's date. A kitchen may ask for any amount in a likely week. If the amount comes in lower than it asked, its ask stands until it answers: take what there is, ask for the rest as extra, or take the week off. An ask that was typed but never sent has to be answered before the plan can go. If the week ends with nothing, the amount and any extra asked beside it are one question. A promised crop whose whole harvest is gone stays on the sheet with every week at 0, so that its asks can be answered; the interview leaves it out.

The public preview and its snapshot are retired. Only the private route can load a calendar. Historical fixtures are for local tests only. The production build removes old sample files. A sample response is rejected even if the server returns it to a private link.

## Photos

The photo index contains approved supplier files in the shared store and the approved originals bundled with the chef app. A replacement changes the image address even when its dimensions are unchanged. An unavailable index can be retried without losing the last good photos. A successful index replaces the previous directory. Images do not create crops or weeks. A variety without a matching photo keeps its name and icon. Farm uploads stay private.

### Shared photos

The planner and the chef link use the same R2 bucket, `lrf-chef-photos`. Only the public photo routes allow cross-origin reads from the planner at `https://loftyendeavors.github.io`. Never replace a grower’s own picture with a catalog thumbnail.

Read `/photos/index.json` for the files actually present. Each entry in `photos[id]` gives the width and height in pixels. Prefer `/photos/<id>-640.jpg` for a thumbnail and `/photos/<id>-1280.jpg` for a large card. If the named size is absent, use `/photos/<id>-original` when the index lists `original`. Keep the original proportions, respect supplier marks and limit the displayed size to the source pixels. A missing photo stays blank.

`fixture/photos.txt` holds Johnny’s image paths and approved full URLs for other suppliers. Each full URL has checked dimensions, format, byte count and SHA-256. Only those exact bytes can enter the bucket. A changed file needs another visual check. Keep unapproved files in `fixture/photos-pending.txt`. A new or changed image needs a fresh id to avoid replacing a cached object.

After deployment, run `node chef/fill-photos.cjs` to fetch the missing entries once through the Worker and verify the index. It reads only public photo routes. For local checks, pass `http://127.0.0.1:8787` as the argument. Test the storage rules with `node tests/chef_photos_test.cjs` after installing chef dependencies.

## Where a chef lands

After the interview the calendar opens on Season with the crops the chef said Yes or Maybe to. A number in Season or Weekly opens that crop's week, ready to type, and one button goes back to the same crop. The calendar never opens on a month that is over. Order for delivery appears two weeks before the first harvest.

## Requests

When a chef finishes the interview, the answers and favorite varieties go to the farm as preferences and show in Chef inbox. They are never demand and hold no amounts. A new browser starts from the kitchen's last answers. Only sending from Review writes amounts to the farm. Sending again replaces that restaurant’s previous plan. Withdrawing clears demand without disabling the link. Requests and extra amounts are for planning and require the grower’s review.

## Where invoices go

A card above the steps, on the calendar and on Season Planning, shows the kitchen the email and address the farm has checked. Yes confirms them. A change waits until the grower answers it in Orders, and the old details are used until then. "Someone else pays" makes a link, `/i/<key>`, for whoever pays: it opens this one card for 30 days, and no harvest, order or price. The page asks `/api/s/<token>/bills` or `/api/i/<key>/bills`, which the plan sync service passes to the order service. When that does not answer, no card is shown. What the card shows and sends is in `src/where.js`, and the card in `src/bills.tsx`.

## Season planning

A link set to Season planning shows every crop the farm picked in Chef links as a picture. One tap puts a crop on the kitchen's list; months, a weekly amount, varieties and a word to the farm are optional. The list stays on that phone until it is sent, and goes to the farm as one planning note, or several if it is long. Another phone or laptop that opens the link starts from the list the farm holds, read back from those notes (`startList` in `src/wish.js`). Picks that browser made before it ever sent are added to it. A list changed there after sending stands, and replaces it. Sending again says that it replaces the earlier list. It holds no harvest and never becomes demand by itself.

## Local verification

Run these commands from the repository root with a recent Node release.

```sh
cd chef
npm ci
npm run build
node build-page.cjs
node harvest_test.cjs
node ../tests/chefsnap_test.cjs
node ../tests/chef_photos_test.cjs
```

Use isolated test sheets for automated input and withdrawal checks. The published Worker uses the SYNC service binding and the PHOTOS bucket. Its production branch is `chef-link/stage-1`. After deployment check the retired preview routes, a permitted private calendar and the corresponding Forecast inbox.
