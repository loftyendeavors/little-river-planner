# Guests: three rough forms (January 1, 2027)

**Form 1, the list of names, picked** January 1, 2027, 11:31 am; drawn in full in `../round-2/`. Nothing is built. A page where the owner invites growers one by one to a farm of their own, and follows how each gets on.

1. **Names.** A list, whoever is stuck first, each with what they wrote.
2. **Where they stop.** The steps of the setup side by side, each guest under the one they reached.
3. **One at a time.** One guest large, with the page they were last on.

The same in all three: the page's large words say who is stuck. Invite a Guest takes a name and makes a link that works once, for a week, and can be shut off until it is used. Nobody types an address; the one a guest signs in with shows once they have joined. Forty places, waiting links included.

**What it reads of a guest:** the setup step reached and the minutes on it, which pages were opened and when, errors, and what they write under "What's confusing?". Never their plan. The guest is told so before joining, and the terms have to say it too.

**Stuck** means an error ended the visit, or the setup was left unfinished for two days. That is a starting guess.

**Made up:** every guest, and the day, January 12. The pages shown are the planner's own on a made-up farm, not a guest's.

**What the service lacks today** (read in `worker/lrf-plan-sync.js`): the owner can list growers by email address (`/growers`), but there is no screen for it, no link that starts a farm, and no record of steps, pages or errors.

`build.py <planner> <folder with the renders and stills> <out.html>` makes one file; `shoot.cjs <out.html> <folder>` presses through it. Checked in Chromium at 390 x 780, 1000 x 640 and 1440 x 900: no errors, nothing cut off. Not seen on a real iPhone or in Safari.
