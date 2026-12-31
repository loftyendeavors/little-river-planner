# Sign-in codes are mailed by Resend

**The six-figure sign-in code is mailed by [Resend](https://resend.com/pricing.md) from a part of the owner's own domain, farmerjosh.com. The domain stays at GoDaddy.** Chosen on December 31, 2026, at 12:35 pm, over moving the domain's records to Cloudflare.

**It replaces,** for the mail alone, "accounts are on Cloudflare only" (Dec 5, 2026). The code is made, checked and kept with the farm's service on Cloudflare as before.

**Why:** the domain already carries Microsoft email, a web address and a payment link, and moving its records can stop any of them. Cloudflare's mail needs the domain's records at Cloudflare, and [writes to anybody only on the paid plan](https://developers.cloudflare.com/email-service/platform/limits/).

**What it costs:** one more company sees the address and the code. The free plan sends 100 emails a day; past that no code goes out until the next day.

**Claude's choices, not answered one by one:**

- Codes come from `planner.farmerjosh.com`, so the records of farmerjosh.com's own mail are not touched. The planner's page does not move there.
- The key given to the service can only send, and only from that address.

It changes `docs/product/shell.md`. The work is #1796.
