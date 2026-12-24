# Towers and flower crates, round 3: the kept page on the shared parts

December 24, 2026. Copies `../round-2/board.webp`, which he kept. No new idea, nothing built. Board: `towers.webp` (full size) and `towers.png` (smaller, under 3 MB).

Towers, crates, plants, flower photos and every figure come from round 2's own files (`tw/`, `crate.js`, `crate2.js`, `../round-1/assets.js`), at the same size on the page. `geo.js` is `tw/geo.json` as a script. Pictures keep their own colors.

## Not on the new page
| Gone | Why |
|---|---|
| "Saved" | While all is well it says nothing |
| Round 1 as "Before", the blue numbers and their 12 notes | They told what round 2 had changed |
| "Your word" and the question about the net | Not asked again. Both pictures stay, 2 inches apart first, still marked Recommended; the facts about the 6 by 6 and 6 by 7 net stand under them |
| Most of the strip of green pot at the foot of the phone's tower | The clock line takes the room; the tower itself is as large as before |

## Changed by the parts
- Main keys on the laptop are 48 high with 15 px letters (56 and 18 before). Count and name of a lettuce stand on one line, not two.
- Names beside the towers are larger, 20 px. "Every other, 1, 2" is 15 px, was 16.
- Minus and plus are the icons; the part's are small letters.
- The three "How many" pictures are about 4% smaller across the board than before.

## Still open
- Crates 2 inches apart or touching, and which net. The page and phones show touching crates, as on the kept board.
- Weak: the flower photos are 124 px and soft when large. The crate's make is a guess. Codex is dark.

## Parts missed
A foot sheet on the phone, choices with a picture (`pk`), a tower, a crate, a rockwool sheet, minus and plus as icons.

## Draw it again
`flock /tmp/chrome.lock python3 docs/design/parts/draw.py docs/design/towers-crates/round-3/towers.js 1.12`, then make the PNG small, from this folder:
`python3 -c "from PIL import Image as I;i=I.open('towers.webp').convert('RGB');i=i.resize((1900,i.height*1900//i.width),I.LANCZOS);i.quantize(256,method=1,kmeans=4,dither=I.Dither.FLOYDSTEINBERG).save('towers.png',optimize=True)"`
