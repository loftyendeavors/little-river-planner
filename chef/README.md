# Private harvest calendars

A grower creates a link for one restaurant and season in Forecast. Treat the complete link as private. Never include links, farm records, real request bodies or credentials in issues, screenshots or test fixtures.

## What reaches a chef

The saved commercial forecast determines which products, varieties, dates, amounts, units and prices the restaurant can see. The chef page reads the published sheet through its own Worker and the plan sync service. It checks on open, on return to the page, when the connection comes back and every 30 seconds while visible. It applies updates between edits. If the sheet is temporarily unavailable, the page shows a waiting message or labels the last successful harvest. A missing or withdrawn link closes the calendar.

The public preview and its snapshot are retired. Only the private route can load a calendar. Historical fixtures are for local tests only. The production build removes old sample files. A sample response is rejected even if the server returns it to a private link.

## Photos

The photo index contains approved supplier files in the shared store and the approved originals bundled with the chef app. A replacement changes the image address even when its dimensions are unchanged. An unavailable index can be retried without losing the last good photos. A successful index replaces the previous directory. Images do not create crops or weeks. A variety without a matching photo keeps its name and icon. Farm uploads stay private.

## Requests

Interview answers and favorite varieties stay on the device. Only sending from Review writes requests to the farm. Sending again replaces that restaurant’s previous plan. Withdrawing clears demand without disabling the link. Requests and extra amounts are for planning and require the grower’s review.

## Local verification

Run these commands from the repository root with a recent Node release.

```sh
cd chef
npm ci
npm run build
node build-page.cjs
node harvest_test.cjs
node ../tests/chefsnap_test.cjs
```

Use isolated test sheets for automated input and withdrawal checks. The published Worker uses the SYNC service binding and the PHOTOS bucket. Its production branch is `chef-link/stage-1`. After deployment check the retired preview routes, a permitted private calendar and the corresponding Forecast inbox.
