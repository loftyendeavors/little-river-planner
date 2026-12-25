# The polish round: how each page is worked (December 24, 2026, 9 pm)
Read `../parts/HOW-WE-DRAW.md` first; it wins over everything here. Drawings only, nothing is built. The owner is Joshua, a market grower: dirty hands, little time, a sharp eye.

**These pages are KEPT.** Their idea, their parts and their places stand. Polish means the same page, better made: spacing, alignment, one clear first thing to see, fewer sizes of letters, truer pictures, calmer color. **Nothing is added that he didn't ask for:** no new figure, column, chart, mark or sentence. Take away more than you add.

1. Look with Read at every `before-*.png` in your folder at full size, crop into it, and write yourself the five weakest things in order. The lead's list in your task is a start; look for yourself and correct it.
2. Mend those five. After each change look at your own picture at full size beside the before picture. If the before picture is easier to read, go back to it.
3. Last, look at it as someone who has never seen it: what is this page for, what would I press first, what don't I understand?

**The same on every page**
- The top bar: Little River 2027, Today, Plan, Nursery, Houses & Fields, Harvest, Crops; at the right Find, Loose ends 3, Undo, Scout. No "Saved", no badge on Today, no arrow at the year.
- Under Plan: Map, Timeline. Successions has no page of its own any more, it lives on the Map.
- Under Harvest, in one row with the date as its title: Harvest sheet, Orders, Inventory, Invoices, Forecast.
- Letter sizes from `../parts/parts.css` (13, 15, 16, 20, 30, 48, 64), nothing under 13 px. Everything pressed is at least 48 px high, on the phone 48 each way.
- Plain American English a grower uses. No dashes as punctuation, no explaining sentences on the page.
- Figures, dates, prices and words stay as they are unless one is wrong; if one is, say so in your report.

**Pictures:** `laptop.png` (1707 x 842), `laptop-2.png` ..., `phone.png` (390 x 844), `phone-2.png` ..., each the page alone at device scale 2, numbered like the `before-` pictures so each stands beside its own. `titles.json` names the states in a few words: {"laptop-2":"A bed open"}. Then
`cd /home/claude/design/docs/design/round-4 && flock <your lock> python3 beside.py <folder> "<page name>" before` makes `first.webp`, which is what he gets. No blue note numbers on any picture.

**Rules of the shop**
- Work only in your own folder under `round-4/`; read everything else, change nothing else. No git commands. Don't start other agents. Don't use WebFetch or web search.
- Many draw at once: run every script that opens Chrome through the lock named in your task, `flock /tmp/chrome.lock python3 ...` or `flock /tmp/chrome2.lock python3 ...`. Draw once per real change, not per idea.
- For his live board, write one line when you start a stage: `echo "2|Straightening the photos" > /tmp/live/<folder>.txt`. The number: 1 looking, 2 drawing, 3 first pictures made, 4 mending, 5 ready. The words: what you are on, up to six plain words.

**Report, short:** the weak things you mended; everything taken away; everything added, with his word for it; what is still weak or not drawn; any product question you met. Don't describe your process.

## His word at 8:59 pm, to every agent
"remind agents, improve polish and make sure its simple, intuitive, very attractive and shows strong data with actionable insights"

How to hold these four together, because adding figures is what spoiled earlier rounds:
- **Simple:** one thing is seen first. If two things shout, one steps back.
- **Intuitive:** what can be pressed looks pressable, and the next step is where the eye already is. No page needs explaining.
- **Very attractive:** real care in spacing, alignment, photos, curves and color. Would a good design studio put it on its own wall? If not, go on.
- **Strong data with actionable insights:** not more figures, stronger ones. Pick the one or two figures already on the page that decide something, make them large and plain, and put what to do about them right beside them ("None Aug 2 to 29" beside "Fill 4 weeks"). A figure that leads to no decision gets quieter or goes. Never a made up figure.
Check your pictures against these four before you report, and say in one line for each how the page meets it.

## His word at 9:13 pm: several rounds
"Have the agents do multiple polish iterations striving for serious improvements every round"

Earlier today more rounds made pages worse, because each round added. So:
1. **Three rounds.** Before each, copy your present pictures to `rounds/1/`, `rounds/2/` ... in your folder.
2. **Each round takes on ONE thing that would make the page seriously better,** not five small ones: what is seen first, the picture that carries the data, the photo, the rhythm of the page, the way a press feels. Ask: what would the best product in the world do here? Draw that one thing two different ways, look at both at full size, keep the better.
3. **A round counts only if it wins.** Put the new picture beside the last at one size. Easier to read in two seconds, and more beautiful? Keep it. If not, go back to the last one and say so. The best round is handed in, not the newest.
4. **Never by adding.** Count what stands on the page before and after: words, figures, boxes, keys, colors, letter sizes. No round may end with more than it began, unless his own words ask for it.
5. The findings of two fresh critics come with your task. Answer each: mended, or why not.
Report in at most twelve lines: what each round changed and whether it won, which round is handed in, what is still weak.
