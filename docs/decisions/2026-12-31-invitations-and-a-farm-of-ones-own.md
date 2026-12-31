# Invitations, and a farm of one's own

December 31, 2026. Issue #1796, step 3. Switched off with the rest of the sign-in (`SIGNIN_OPEN` "0"). The page it serves, People and Devices, is kept (`docs/design/sign-in/people-1/`).

**Claude's choices, not answered one by one:**

- **A person is known by an id, not by an address.** So someone invited by name needs no address, and changing an address signs nobody out.
- **An invitation works once and lasts a week.** What is stored is a digest of its key; the link carries the key after the `#`, which a browser never sends. For the whole farm it lets the person in; for the day's jobs it gives a helper's own key, as before.
- **The owner is whoever first proves an address with the farm's passphrase, and never somebody invited.** So nobody is invited to the whole farm before it has an owner, and an invitation left over from before opens nothing.
- **The device that proves the owner's address is the owner's from then on.** One signed in before devices were written down is given a new sign-in that names it.
- **While an invitation to the day's jobs waits, the planner keeps that page up to date,** so the helper finds the jobs there the moment they join.
- **An address is always one its owner has read a code at,** the farm's first one too. That code opens no door.
- **Only the owner makes a key that would outlive a person:** a helper's, and the one for the widget's page of jobs.
- **Only growers the owner has asked can start a farm,** forty at most. One who signs in with that address gets a pass, good for half an hour and for one farm, and no farm is made without the version of the terms they agreed to, kept with the time.
- **A farm started so has no passphrase.** Its key is made by the service, kept in the same private bucket as its plan, and only signs its tokens. Nobody can sign in with it, so whoever started the farm can't be taken off it.
- **Codes are counted by the place that asks,** and all of one machine's IPv6 addresses are one place.

Not done: taking a started farm away, and moving a farm to another owner.
