# Restaurant orders: the first draft (Dec 21, 2026)

Copyright (c) 2026 the owner of the Little River Farm Planner. All rights reserved. See LICENSE.

- **The farm's side:** `index.html` · **a sample kitchen's side:** `chef.html`. Live under https://loftyendeavors.github.io/little-river-planner/docs/design/chef-orders/
- Made-up kitchens and amounts, kept in the browser that opens it. Nothing is sent, no real kitchen, plan or invoice is touched. An order sent from the chef page arrives on the farm page in the same browser.
- **What is real in it:** the order rules (`worker/orders/book.mjs`) and the chef page (`chef/src/app.tsx` on `chef-link/stage-1`), both unchanged. The farm page is the new drawing.
- `film-frames.png`: the frames of the owner's film it is drawn from. The page in the film was hosted on ChatGPT and was lost with that account.
- Rebuild: `node docs/design/chef-orders/source/build.mjs <a checkout of chef-link/stage-1, npm ci run in chef/>`. `farm.js`, `chef.js`, `farm.css` and `chef.css` are written by it.

## The real path, already in place
A kitchen's private link (`lrf-chef-link`) sends an order to the sync service, which hands it to `lrf-orders`; the planner's Orders tab reads the same book. Only the farm's screen changes.

## Beyond the film
Still to pick on the harvest sheet, the Inventory tab, Undo, and the phone's layout are drawn here for the first time.

## The build
#923 (the page wiped after an invoice), then #977 (this screen), #978 (Undo), #979 (QuickBooks; waits on the owner). Delete this folder's pages once #977 is live.
