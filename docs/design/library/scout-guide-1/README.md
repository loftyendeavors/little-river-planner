# Scout takes you through the day, first drawing

December 23, 2026, 2:50 pm. His idea, 2:39 pm, on the film of the home page moving: "I like this, especially if scout can "guide you thrhough it" and as you answer to her she moves you through the task list with motion". **A first drawing, not kept; nothing is built from it.**

`scout-guides-you.mp4` is 45 seconds, silent, with her words on the screen; `scout-guides-you.png` is eight stills from it. `python3 film.py` renders the film (about two minutes), `python3 film.py stills` the board. It uses the parts of `../home-page-4/`.

## How it goes
1. **One press on Scout's crest on Today.** Her bar takes the place of the page bar. The page stays, so nothing new has to be learned.
2. **The job she means is always the top block.** The next one rises out of the list into it, in the list's own order.
3. **"Yes" ticks it and it lifts away. "Not yet" lowers it to "Left for now"** and changes no date. Both are also keys, for a loud house or a full hand.
4. **An amount is said back and asked before it is saved.** Everything else is asked with its name and amount, so one yes is enough.
5. **What she can't save, she shows and waits for a press:** a set point, a week of water, moving a planting (his rules of December 21 to 23).
6. **She ends with what is left, and stops.** Nine marks along her bar show how far along he is: green done, amber left.

## Rules it takes over, not new ones
- From the talking build (#1210, #1243): a yes counts only after she has finished asking; the microphone is shut while she speaks; "undo" takes back the last thing.
- From the walk by voice (#1217): only words that fit the open question count; anything unclear is asked once more, shorter; after three misses she waits.
- **She does not say a restaurant's name, a price or an order aloud,** because her words go to ElevenLabs (`docs/PRODUCT.md`: Scout never sends customers, prices or orders). The screen shows Wicked Oyster; she says "twenty pounds of cucumbers by Friday".

## For whoever builds it
**The walk by voice and this are one thing:** a list of questions, each with what counts as an answer, what it saves and what moves on the page. Build that once, and give the walk and the day each a list. #1217 is not started, so it can still be done this way round.

It waits for #1243 (she talks back), #1216 (her voice, joined to the bar) and the home page.

Her lines in the film are 540 characters. At the half cent per 100 measured on December 23, a run costs about 3 cents in voice, and listening 0.8 cents a minute.

## Not settled
- Whether she offers it herself in the morning, or waits to be asked. Recommended: waits, with one line on Today.
- Whether she tells him where to go next, or keeps the list's order. The list goes by what is late, not by where he is standing.
- What happens when the phone locks in his pocket. A web page loses the microphone then. Not tried on his iPhone, nor in a house with the fans on.

Real: the jobs, amounts and places of July 8. Made up: what is late, picked and found, and every reading.
