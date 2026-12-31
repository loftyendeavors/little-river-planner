# A new phone signs in with an emailed code

**The planner sends its own code from an address of our own, so the sign-in page is the planner's own.** Chosen on December 31, 2026, at 12:22 pm, over Cloudflare's own sign-in page and over keeping the passphrase (#1796). Who mails the code, and from where, is in [its own decision](2026-12-31-sign-in-codes-by-resend.md).

**Claude's choices, not answered one by one:**

- An address gets six codes a day, each good for ten minutes and five tries; one place gets ten an hour, and everybody together forty.
- An address nobody has named is answered as one that is, and the page says to ask whoever runs the farm.
- Every device that signs in has a small record of its own, and signing it out deletes the record. Taking an address off its farm's list signs out every device it was used on. A device that signed in before there were records is given one when its token is next renewed, within about a week of use; one that has not been back since can only be shut out by a new passphrase.
- The first address a farm names is its owner's. Only the owner, or a device with the passphrase, says who signs in.
- The mail holds a button beside the six numbers. It signs in the device it is pressed on, and what it carries is never sent to a server by the browser.
- The passphrase keeps working until sign-in by code has been in for two weeks. A device that is signed in is asked nothing.

It changes `docs/product/shell.md`.
