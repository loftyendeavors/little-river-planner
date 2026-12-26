# His answers to review book 5
December 26, 2026, 8:59 to 9:06 am, pressed on the dashboard and sent again in the chat at 9:07 am. Words copied as typed, checked against the dashboard's store. 7 Approve, 3 Change, 1 page that was only a question. **Approve is his "keep it".** The pages are in `../round-7`, `../round-6` and `../dashboard/spec.py`.

| | Page | Answer | His words, and what he pressed |
|---|---|---|---|
| 1 | The farm walk | **Approve** | |
| 2 | The stem wheel | **Change** | "tih sis fine for now but a now more simple illustration could be better" |
| 3 | Leaned and lowered | **Change** | "this could be a clearer interface". A picture on the page: not answered |
| 4 | Water, This week | **Approve** | The small cards at the foot, Every zone: **Take them out** |
| 5 | Water's 50 small windows, down to 10 | **Approve** | The clocks' runs go into the records by themselves, and he is asked only when a station has no zone: **Yes**. A season goal for each garden, in pounds an acre: **Yes, I want goals** |
| 6 | Planting on the Map | **Approve** | Which bed comes first: **One that just finished a crop** |
| 7 | A bed's card, with its drip lines | **Change** | "this looks very sloppy but the concept is right. sometimes drip lines are aligned with the crop rows, other times set in-between. this needs to be easily configurable. interface wise this needs to be refine and beautified as well." |
| 8 | A garden's own settings | **Approve** | |
| 9 | Making a garden, and changing one | **Approve** | A bed is taken out whose crop is already sown: offer only Keep the beds, until its last pick: **Yes** |
| 10 | The Map for a new grower's farm | **Approve** | Gardens may stand closer together than they really are: **Yes, order and side kept** |
| 11 | When does open ground close in fall? | question | Field beds stop showing open: **After October 1**. "this need to be a very clearly named and easy to select option distinct from frost. scout should suggest. some crops have no end to planting such as in hoop-house, over overwintered crops like spinach or carrots as an example or extremely cold hardy crops like kale and collard greens" |

## The quick decisions on the dashboard
| Question | Answer | When |
|---|---|---|
| You skip a sowing. Does that mean it was not sown? (#1361, #1411) | **Yes, not sown** | December 26, 3:42 am |
| Is the order of work right? | **Yes, this order** | 8:57 am |
| You move a vent's opening temperature. Should limits you set yourself move along? (#1372) | **Yes, move them too** | 8:57 am |

## How Claude reads the three changes
Claude's reading, not his words. Put it to him as a drawing, not as a question.

- **The stem wheel:** "fine for now", so it is built as drawn. A simpler stem comes in a later round and holds nothing up.
- **Leaned and lowered:** the way of working is not turned down, the page isn't clear enough. No picture until he sends one: every plant drawn or made for it was turned down.
- **A bed's card:** what it does stays. Each bed says whether its lines lie **on the rows** or **between the rows**, one press for each, and a line can still be moved by hand. The look is drawn again.
- **Fall ground:** the date exists already, as "Outdoor planting ends" (`lastOutdoorField`, October 1, `js/farmdates.js`), one date for every crop. The new Map has to follow it. Missing: an easy place to set it apart from the frost date, Scout's suggestion, and a way for a crop to have its own last day or none. Greenhouses and hoop houses have no end already (`fieldPlantingWindow` in `js/engine.js`), as long as the garden isn't entered as open ground.
- **Said to him, a caution:** kale and collards live through the cold, but one planted late hardly grows once days are under ten hours, here from early November to early February (worked out by the FAO-56 formula). So a crop's own last day fits better than "no end" for them; "no end" fits what is meant to stand through the winter.
