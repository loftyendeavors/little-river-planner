# Google and Face ID as ways in

December 31, 2026. Issue #1796, step 2. Switched off with the rest of the sign-in (`SIGNIN_OPEN` "0").

- **Google only shows whose address it is.** The farm still has to have named that address, as for a mailed code. The page goes to Google and back whole, with no script of Google's on our pages, and asks for the address and nothing else.
- **Google is believed only for addresses it runs:** gmail.com, and companies that keep their mail with Google. For any other address it once saw proved, the grower gets a mailed code, because that address may have changed hands since.
- **A company address given to a new person does not open the farm for them by Google.** A code mailed to that address still does, for whoever reads its mail. The farm keeps a mark of the Google account an address first came in with. The owner takes the address off and adds it again to let the new person in.
- **Face ID, a fingerprint or Windows Hello** (a passkey) is made only on a device already signed in by email or Google. It opens what its grower's address opens at that time, so taking an address off the farm ends its passkeys too.
- **Signing a device out takes its passkey with it,** also when the passkey was made there and reaches other devices through iCloud or Google. Otherwise whoever knows a lost phone's own code would be back in with one press. The other devices stay signed in, and make a new passkey when next asked.
- **A device has one passkey.** A second one made there takes the first one's place, so that signing the device out leaves none behind.
- **Passkeys are tied to planner.farmerjosh.com** and are not offered at the older address. Changing the address later would end every one of them.

Not tried: a real Google client, or a real phone. The checks use real keys and signatures against a stand-in for Google.
