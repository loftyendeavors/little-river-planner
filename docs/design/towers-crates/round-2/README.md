# Towers and crates, round 2

December 24, 2026. **Drawn, waiting for his word. Build nothing yet.** Look at `board.webp` (full size) or `board.png`.

## His words
- Towers: "This is massive improvement"; "much improved but needs a polish run". Several varieties: whole towers first.
- Crates: "this is very cool, improve illustrations, etc. and polish but keep the concept. have someone way to include net in the photo and have crops naturally meet netting spacing so the plants land in middle". How many: "It depends on the flower ... have it match the hortinova netting".

## What changed
| Towers | Crates |
|---|---|
| One light from the left, a shadow under each plant, edges cut clean of the photo's background | The painted flowers are gone |
| Whole towers and shared ones stand apart; each name is level with the middle of its own plants | The net is drawn over the whole row, 6 inch squares, a plant in the middle of each |
| The sheets use one green in four steps | A real photo in a circle says what goes in a square; once planted, the young plant itself |
| Phone: sections numbered 1 to 11; the count on each choice of ports | Phone: the crate upright between its neighbors; one flower lit at a time |

## Kinds of crate picture tried
Photo circles (kept, for planning), young plants rendered in 3D from above (kept, for planted), both together (cluttered, gone), line drawing in the icon style (stock and snapdragon look alike, gone).

## The count
A crate is 16 by 24 inches, its long side across the row; four squares fit the 24 exactly.
| | Touching, three crates | 2 inches apart, each crate |
|---|---|---|
| One a square | 12, 8, 12 | 12 |
| Two a square | 24, 16, 24 | 24 |
| Every other square | 6, 4, 6 | 6 |

Touching, no way of laying the net does better than 1 inch from a crate's edge for some rows: crate edges fall at 0, 4 and 2 inches within a square, so 1 inch is the most any plant line can keep. 2 inches apart, a crate and its gap are 18 inches, three squares: every crate is alike and no plant is nearer than 2 inches. In 12 feet both give 96 plants, from 8 crates instead of 9. The screens show touching crates until he answers.

## Real, example, assumed
- **Real:** 7 towers on May 6 and their places, 44 ports, 10% spares, crate size, stock and snapdragons in crates on March 1 (from round 1's figures).
- **Looked up:** Hortonova FA, for horizontal use, is 6 by 6 and comes 36, 42 and 48 inches wide; FG, upright, is 6 by 7 ([Johnny's chart](https://www.johnnyseeds.com/on/demandware.static/-/Library-Sites-JSSSharedLibrary/default/dw089d04f0/assets/information/hortonova-comparison-chart.pdf)). Spacing: [stock](https://www.johnnyseeds.com/growers-library/flowers/stock-key-growing-information.html) 4 to 6 inches, [lisianthus](https://www.johnnyseeds.com/growers-library/flowers/lisianthus/lisianthus-key-growing-information.html) 4 to 8, [pinched snapdragons](https://www.johnnyseeds.com/growers-library/flowers/snapdragon/snapdragon-key-growing-information.html) 6 to 12.
- **Example:** the four lettuces sharing towers, what is planted, 6 mixed crates, the three flowers together, which flower takes one, two or every other square. Two a square is 3 by 6 inches: the room of about 4¼ inches each way, but 3 inches along one side is closer than the advice for lisianthus.
- **Assumed:** the crate's make and color (no photo of his seen), that its long side stands across the row, and how big the young plants are. The snapdragon photo is Double Frappe Apricot, standing for all.

## Weak
1. Flower photos are 124 px seed company pictures: soft when large, and not usable for other growers. His own are needed.
2. The crate is a guess until he sends a photo of one.
3. Codex still reads dark and busy on a tower; its cut-out comes from one photo.
4. The net's outer strips (it is wider than 24 inches) are drawn as short ends only.
5. Mixing densities in one crate (one flower at two a square beside another at one) has a control but no picture.

## Draw it again
1. `<python with bpy> crate3d.py crate /tmp/tc/r/crate.png 1 40`, and `stock`, `snap`, `lisi` with seeds 1 to 4 at 80, as `/tmp/tc/r/stock-1.png` and so on. Then `python3 pack.py` makes `crate2.js`. Only needed to change the pictures.
2. `python3 tower-pics.py` makes `tw/` from round 1's tower and plants.
3. `python3 board.py` makes the board. Checks for words cut off, letters under 13 px and phone keys under 48 px.
