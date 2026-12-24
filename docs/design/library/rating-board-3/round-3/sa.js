const im=(n,w)=>`<img src="before/sa${n}.webp" style="display:block;width:${w}px;border-radius:${n==1?44:20}px;box-shadow:0 0 0 1px #d5ded9">`;
/*board*/
document.body.innerHTML=`<div class="sheet"><h1>Scout and Autopilot in the new pages</h1><p class="lead">Each keeps the job you gave it. Autopilot suggests water, feed and climate and sends nothing until you approve. Scout listens, explains and takes you through the work. The water example is made up.</p>
<div class="sa9"><div><h3>The day, on the phone</h3><p>Scout offers once, in writing. What Autopilot suggests comes last, with its green mark.</p>${im(1,390)}</div>
<div><h3>The day, on the laptop</h3><p>The same two lines under the calendar bar.</p>${im(2,1034)}
<div class="sb9"><div><h3>Forecast</h3><p>Press “Why these two?” and Scout says what the planner weighed.</p>${im(3,560)}</div><div><h3>Putting off a job</h3><p>Say it in place of pressing.</p>${im(5,440)}</div></div></div></div>
<div class="part"><h2>Crop data</h2><p>The same line that stands at the foot of your crop card on the map.</p>${im(4,1000)}</div>
<div class="part"><h2>In the other drawings</h2></div>
${notes(['<b>Map:</b> Scout is at the foot of the crop card. A bed that is too dry shows Autopilot’s mark.','<b>Timeline:</b> a pressed planting opens the same crop card, with Scout.','<b>Successions:</b> say “12 pounds of beans a week in August” and the boxes fill in.','<b>Pests:</b> “Dry the leaves” is an Autopilot suggestion for the house. Scout takes a find or a photo.','<b>The walk:</b> Scout can ask every question aloud. The week’s move goes to Autopilot after you approve it.','<b>Seed count:</b> Scout leads it, as you kept it.'])}
${ask('<b>Your word:</b> are these the right places?')}</div>`;
