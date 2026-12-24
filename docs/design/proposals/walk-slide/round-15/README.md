# The farm walk, round 15 (Dec 24, 2026): lean and lower, and the stem wheel

Waiting for his word.

| His words | Drawn |
|---|---|
| "its very cheesy looking and needs work"; "still needs serious improvements" | The rendered row is gone. One real row, side on, to scale, in one green line |
| His cucumbers are leaned, not coiled | House B has its own vine, leaned the same way, out of its bag |
| "grower guided tasks asked about and entered when done, no nudge ... you should learn that" | One question. Yes is one press. His own dates; "next around" only from the fourth entry; never late |
| Stem wheel: "Love this, but animations should be smoother and needs a polish round" | The same stems. Numbers ride with them; everything turns as one piece |

| File | |
|---|---|
| `walk-r15-lean-and-lower.webp` | The board |
| `walk-r15-movement.mp4` | Both movements, 60 frames a second, 9 seconds |
| `walk-r15-press-it.html` | To press. `#lower` or `#wheel`; phone or laptop by the window's width |
| `row.js`, `row.css` | The row: `new Row(element, {...})`, then `set(vine, inches, level)` |
| `app.js`, `app.css` | The pages |

Draw it again: `python3 build.py page.html`, `shots.py page.html dir`, `board.py dir`, `film.py page.html out.mp4`. The stems come from `../round-14/stems`.

## Kinds of picture tried
1. **Every vine in full line.** True, but a thicket: nothing to follow.
2. **Flat shapes, no line.** Calm, but heavy, and the fruit and leaves run together.
3. **Bare diagram,** stems and strings with no leaves. Clear to a grower, an engineer's sketch to anyone else.
4. **One vine in ink, the rest pale. Used.** The eye follows one vine from its root to its hook, before and after.

On the laptop the row is half done: left still at the wire, right let down.

## To scale
- Everything is in inches in `row.js`: wire 84, vines 18 apart, stem about three quarters, tomato leaves up to 14.
- **What comes down lies down.** A stem does not stretch, so a vine let down 1 ft lies 1 ft longer and its hook moves 1 ft along.
- **This differs from round 14,** which said "1 ft and one plant" after Johnny's. Both hold only where vines stand 12 in. apart. At 18 in., one plant along is 18 in. down. The arrows show the measured foot; press 18 in. and the hook lands one plant along.
- The lowest leaves and fruit go when a vine is let down more than a foot, so nothing is laid on the bed. He would have to strip them first.

## Movement
| What | How long | Easing |
|---|---|---|
| A vine comes down and along | 900 ms each, the next starts 70 ms later, from the leading end | Ease in and out, cubic |
| Another amount pressed, or Undo | 420 ms, all together | The same |
| Wheel, finger down | None: it follows the finger | |
| Wheel, let go | 360 to 620 ms, longer for a longer throw | One spring, no bounce, starting at the finger's speed |
| Wheel, a stem pressed | 380 ms | The same spring |
| Past 6 or 16 mm | Gives up to about 0.7 of a stem, then returns | The same spring |
| The white key under the feet | 260 ms | `cubic-bezier(.3,0,.1,1)` |
| Reduced motion | The rows and wheel jump to the end | |

**Why the wheel is smoother:** round 14 painted the stems again on a canvas every frame and swapped the figures under them. Now one number moves everything, and only position and opacity change. Sharp and soft stems are two pictures laid over each other. The phone ticks once as each size passes.

**For the build:** the row is heavy while it moves (about 46 to 72 ms a frame here, on a machine with no graphics chip). Make each pale vine one picture and keep only the inked vine as line. Not tried on a real phone.

## Real and example
- **Real:** House A, four beds, two rows a bed, cherry in bed 1 and full size in 2 to 4; vines 16 to 18 in. apart; House B's cucumbers in bags; the five size words and their limits, from the walk's rules.
- **Example:** the 7 ft wire (Johnny's gives 7 ft as the least), the dates, "every 9 days", 3 ft so far, all stem readings, "West" and "East", which way the row leans, the hook and spool, the bag's size and spacing, how much stem already lies down.

## Weak
- The inked tomato gets dense on the small picture on the Change page.
- The stems are still renders beside a line drawing: two kinds of picture in one walk. Left, because he loves them.
- "Type it", "Not this week", "Next", Back and Close do nothing in the page to press. The bank card page of round 14 stands and is not drawn again; the wheel here uses a usual phone's millimeter. On a laptop the true size needs the card once too.
- House B's Change page still lists House A's beds.

## Checked
Pressed through at 1707 x 842 and 390 x 844, and on the phone with reduced motion: Yes, Undo, Yes, three plants on the wheel. No script error, no key under 48 px. No other sizes.

## Open
1. How high is the wire in House A?
2. Which way does each row lean?

## Sources
[Johnny's](https://www.johnnyseeds.com/on/demandware.static/-/Library-Sites-JSSSharedLibrary/default/dw0e629322/assets/information/tomatoes-greenhouse-pruning-string-trellis-instructions.pdf): wire at least 7 ft, about 1 ft of string, always the same way. [Kentucky](https://ccd.uky.edu/sites/default/files/2026-06/ccd-sp-21_highwiretoms_accessible.pdf): the hook moves along to the next plant, down the whole row. The rest as in round 14.
