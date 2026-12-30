# When a planting fails under a roof, round 1

Drawn December 30, 2026. A drawing only: nothing is built, and the design waits for an answer in the review book.

## The goal
The page kept for field beds (`../round-2/`, #1721), for a bed in a greenhouse or tunnel. The grower marks a planting as failed, sees what can still go in the bed, and learns which kitchens to tell, and about which weeks.

**One example.** On April 20, 2027, Kardinata fails in House A bed 4, 40 ft. 306 lb is lost, June 12 to November 25. Tomatoes sown the same day pick from August 26, 13 weeks instead of 24. Plants bought in and set out by April 27 pick from July 8, 20 weeks. The other tomato beds give 24 lb a week from June 14 to July 11, against 35 lb promised. After that there is enough.

## Why houses were left out
#1721 put greenhouse beds out of scope, and `js/bedchoices.js` stops at any garden that isn't a field. Run on a house bed without that stop, it gives wrong answers, because the plan lacks these figures:

| Missing | What goes wrong | What the drawing does |
|---|---|---|
| Pounds a week for a season-long crop. The plan has a season's total | Tomatoes sown again on April 20 count 306 lb in 13 weeks, the same as the lost bed in 24. The loss would look like nothing | Measures each choice in weeks of picking, and says why |
| Which crops suit a house | About 33 crops are offered, such as radishes and carrots with field yields | Offers only crops the plan already grows in that kind of house |
| Fall light. Days to the first pick are the same in every month, except for full-size tomatoes sown October to March | A first pick in October or later is dated too early | Says "Fall light may make it later" on those |
| When bought-in plants could arrive | Nobody can look it up | The grower sets the day, a week at a time |
| The last day of picking, in this copy of the plan | Heated crops run to December 31 | Sets November 25 on the copy, the day named in #555 |

The first can be settled today: Crop Figures takes pounds a week. Once it is typed for a crop, this page can show pounds, as the field page does.

## The forms
| Form | Shows | Good and bad |
|---|---|---|
| 1. One question at a time (**advised, finished**) | The kept field page with a house's answers | One page to learn for the whole farm. One bed at a time: a whole house lost is up to 12 plantings marked one by one |
| 2. The house from above (rough) | House A's four beds as the Map has them. Press each bed that failed, then what goes in | Best when a whole house is lost. A long page for one bed, and no kitchens yet |
| 3. The season as hills (rough) | Feet of bed picked each week, the hole, and when a choice fills it | The gap is seen at once. Says least about what to do |

Form 1 is advised because the same form was picked and kept for field beds.

## What differs from the field page
- Weeks of picking in place of pounds, with one line that says why. The line is left out for a crop picked over a fixed time, such as cucumbers.
- "Plants Bought In", with the day they arrive.
- "The only one here from another family", when just one choice is. Which disease or pest killed the crop is not asked, so the page can only point to it.
- The kitchens hear only the weeks they come up short. `js/tellkitchens.js` names every week the lost bed would have been picked, which says too much when the other beds still pick.
- A choice with less than two weeks of picking is left out.
- The row that counted removed jobs is gone from the last page.

## What answers the earlier rounds
Round 1 asked for form A and more polish; round 2 was approved with no words. So the letters, cards, hills, keys and last page are the kept ones, and `page.css` holds only what a house adds.

## Made up, and not checked
- The plan is the farm's own, as it stood on December 21, 2026. Later changes to the live plan are not in it.
- Both kitchens and their orders are made up. The weekly pounds they are held against come from the plan's total, spread evenly over the weeks of picking.
- If bought-in plants come early enough to pick before July 11, the kitchens' weeks don't shorten yet.
- In form 2 the choices and dates are worked out for bed 4 and shown for every bed pressed.
- The two weeks, and October as the start of fall light, were chosen for the drawing.
- Not tried on a real phone or in Safari.

## Left for the build
- Beds that two plantings share by rows (House A bed 3, House B bed 2).
- A whole house lost at once, if form 1 is kept.
- Seed on the shelf for the choice.

## The files
`index.html` is form 1 and `rough.html` forms 2 and 3 (`?form=3`); both open from a copy of the repository served over http. `choices.js` works out every date and figure with the planner's own engine, so it can become part of `js/bedchoices.js`. `behind.webp` is a picture of the Map, only there to stand behind the window on a computer.

| Still | Shows |
|---|---|
| `house-1-phone` | All the choices with bought-in plants open, the kitchens, the last page |
| `house-1-computer` | The first question on a computer |
| `house-1-forms` | The three forms side by side; form 2 with all of House A lost |
