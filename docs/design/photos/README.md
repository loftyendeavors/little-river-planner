# One photo for every crop

166 crops, 166 photos: the 154 of `../round-3/crop-library/crops.js`, the ten microgreens and the two cover crops of `js/library.js`.

| File | What it is |
|---|---|
| `<id>.webp` | The photo for drawings, 640 px on the long side. A preview made from a screen capture, not the app's file |
| `names.json` | Crop name as in `crops.js` to photo id: `names["Hot peppers"]` |
| `contact.webp` | All photos on one sheet, by the page's groups |
| `photos.txt` | Where the full-size photos are, in the format of the store's list (`chef/fixture/photos.txt`) |

In a drawing: `<img src="../photos/${names[crop]}.webp">` with `object-fit: cover`. Microgreens are named "Basil (micro)", cover crops "Cover: oats/peas".

## For the store

- 37 are on the store's list already under the same id; 35 are there as a variety and get a crop id here; 82 are new from Johnny's; 12 are new from Wikimedia Commons.
- Johnny's files are 1800 px wide (snapdragons 1792). Many have white bars at the sides **in the file**. They are cut off here; the store has to cut them too.
- With the bars off, 24 are narrower than 1280 px (995 to 1271): wheatgrass, amaranth greens, kale, daikon, garlic chives, turnips, Swiss chard, nasturtiums, rhubarb, sweet peas, edamame, paste tomatoes, delphinium, rudbeckia, shiso, onions, zinnias, lisianthus, parsnips, daucus, basil, Hakurei turnips, carrots, larkspur.
- The Commons lines are commented out: the store needs each file's SHA-256, which is measured when the file is fetched. Those files are 1921 to 6000 px wide, up to 21 MB (gladiolus).

## Credits the app has to show (CC BY)

Ginger, tarragon, lemongrass: Forest & Kim Starr, CC BY 3.0. Sunchokes: Christian Guthier; lilies: Geoff McKay; anemones: Andy Morffew; gladiolus: James Johnstone, all CC BY 2.0. Purslane: Robert Flogaus-Faust; mâche: Dguendel; callas: Bjankuloski06, all CC BY 4.0. Peonies (Nathanieljoyce) and horseradish (Fructibus) are CC0. Say that the pictures were cropped or resized.

## Weak ones, to replace when a better photo turns up

- Tarragon (a tired nursery plant), mâche (a garden row, tall picture), lemongrass (brown tips, no stalks), horseradish (one cut root). Johnny's horseradish photo has price signs in it.
- Arugula and sunflower microgreens: one seedling each; it is all Johnny's shows.
- Ranunculus is the small-flowered Butterfly type, so it does not look like the florist's ranunculus most growers expect.
- Burdock has a corner of a price tag, asparagus has lettering on the crate.
- Cardoon and winter rye are field pictures; broccoli raab and grape tomatoes are on the plant. Arugula, tatsoi and sorrel are on plain white.
- Stand-ins: Chicory is Belgian endive, Dandelion greens is Italian dandelion (Clio), Dry beans is a shell bean (Flambo), Seasoning peppers is Mad Hatter, Cress is upland cress, winter rye/vetch shows rye only.
