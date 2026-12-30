/* What Scout hears on the farm walk (js/walktalk.js, #1217): a phrase, the page that is open, and what it is taken for. Beside the clear answers
 * stand the ones that must be asked again: talk beside the walk, a word that was refused, two words at once, and a name this house can't have.
 * usage: node walktalk_test.cjs <app-dir> */
'use strict';
const path = require('path');
const T = require(path.resolve(process.argv[2], 'js', 'walktalk.js'));

const beds = (...crops) => crops.map((crop, i) => ({ id: 'b' + (i + 1), label: String(i + 1), crops: [crop] }));
const A = { crops: ['tomato', 'cherry'], beds: beds('cherry', 'tomato', 'tomato', 'tomato') };
const B = { crops: ['cucumber', 'pepper'], beds: beds('cucumber', 'pepper', 'pepper') };
A.ids = 'thrips aphids mites whitefly russetMites leafminers caterpillars septoria bacterial leafMold powderyMildew yellowLower earlyBlight lateBlight tswv edema leafRoll bactSpeck bactSpot ghostSpot cracking blossomEndRot blotchy catface sunscald grayMoldFruit zipper puffy blossomDrop grayMold wilt aerialRoots bacterialCanker pith rootRot nDef pDef kDef feDef bDef caDef sDef mnDef leak drySpot puddle'.split(' ');
B.ids = 'thrips aphids mites broadMites whitefly caterpillars fungusGnats powderyMildew downyMildew bactSpot yellowLower paleTop angularLeafSpot tswv edema blossomEndRot grayMoldFruit crooked fruitYellow sunscald cracking blossomDrop wilt grayMold gummyStem rootRot nDef kDef feDef caDef pDef sDef leak drySpot puddle'.split(' ');
const at = (house, page, more = {}) => ({ page, ...house, before: true, ...more });
const lookA = at(A, 'look', { crop: 'tomato' }), cherry = at(A, 'look', { crop: 'cherry' }), lookB = at(B, 'look', { crop: 'cucumber' });
const up = at(A, 'signs', { crop: 'tomato', look: 1 }), down = at(A, 'signs', { crop: 'tomato', look: -1 }), stem = at(A, 'stem', { n: 0 });
const newA = at(A, 'new'), newB = at(B, 'new'), where = at(A, 'where'), whereB = at(B, 'where'), much = at(A, 'much'), muchB = at(B, 'much'), mid = at(A, 'mid', { crop: 'cherry' }), open = at(A, 'open'), soil = at(A, 'soil');
const review = at(A, 'review'), leaks = at(A, 'leaks'), kind = at(A, 'lkind');
const rows = at(A, 'lowrows', { rows: [['2', 1], ['2', 2], ['3', 1], ['3', 2]].map(([bed, row]) => ({ key: bed + '.' + row, bed, row, of: 2 })) });
const move = at(A, 'move', { kind: 'move', ways: [{ id: 'days', label: 'Warmer days' }, { id: 'drier', label: 'Drier beds' }, { id: 'more', label: 'More fruit' }] });

/** A result in one line, as the lists below write it. */
function show(r) {
  if (!r) return '-';
  const w = r.where && [(r.where.beds || []).join('+'), (r.where.spots || []).join('+'), r.where.much || '', r.where.sample ? 'sample' : ''].join('|').replace(/\|+$/, '');
  if (r.do === 'answer') {
    const v = r.v?.looks ? Object.entries(r.v.looks).map(([c, l]) => c + ':' + l).join(' ') + (r.v.signs?.length ? ' ' + r.v.signs.join('+') : '') : Array.isArray(r.v) ? '[' + r.v.join() + ']' : r.v?.way ? 'way:' + r.v.way : String(r.v);
    return [v, r.rows && r.rows.join(), r.kind, w, r.text].filter(Boolean).join(' ');
  }
  if (r.do === 'find') return r.codes.join('+') + (w ? ' ' + w : '');
  if (r.do === 'which') return 'which ' + r.of + (w ? ' ' + w : '');
  if (r.do === 'place') return 'at ' + w;
  if (r.do === 'what') return 'what ' + (r.code || r.say.split(' ')[0]);
  if (r.do === 'fix') return 'fix ' + r.text;
  return r.do;
}
const same = (q, words, want) => words.map(w => [q, w, want]);
const CASES = [
  // how a crop looks
  [lookA, 'Bullish.', 'tomato:2'], [lookA, 'bull ish', 'tomato:2'], [lookA, 'uh, lush', 'tomato:1'], [lookA, 'Lash', 'tomato:1'], [lookA, 'lien', 'tomato:-1'], [lookA, 'a little lean', 'tomato:-1'], [lookA, 'they look balanced', 'tomato:0'],
  [lookA, 'Spin Lee', 'tomato:-2'], [lookA, 'spindle', 'tomato:-2'], [lookA, 'bullish with curled tops', 'tomato:2 curl'], [cherry, 'lush', 'cherry:1'],
  ...same(lookA, ['not bullish', 'they aren’t lean', 'between lush and bullish', 'bullish last week', 'less lush', 'good', 'the fan is loud', 'line', 'flush', 'bully', '', 'cherry', 'full size, cherry', 'my neighbor said lush was playing loud radio music again'], '-'),
  [lookA, 'full size bullish, cherry balanced', 'tomato:2 cherry:0'], [lookA, 'cherry balanced, full size lush', 'cherry:0 tomato:1'], [lookA, 'full size and cherry are lush', 'tomato:1 cherry:1'], [lookA, 'the cherries are lean', 'cherry:-1'],
  [lookB, 'both balanced', 'cucumber:0 pepper:0'], [lookB, 'they’re all balanced', 'cucumber:0 pepper:0'], [lookB, 'both lush and lean', '-'], [lookB, 'peppers bullish', 'pepper:2'],
  // the signs, and one put right in the next breath
  [up, 'curled tops', '[curl]'], [up, 'curled and suckers', '[curl,shoot]'], [up, 'big pale flowers', '[pale]'], ...same(up, ['none', 'none of these', 'no'], '[]'), [up, 'no, lush', 'fix lush'], [up, 'actually lean', 'fix lean'], [up, 'no, suckers', 'fix suckers'], ...same(up, ['no suckers', 'I don’t see any suckers', 'curled tops but no suckers'], '-'), [lookA, 'lush, no curled tops', 'tomato:1'],
  [down, 'small flowers', '[small]'], [down, 'pale new leaves', '[pale2]'], [up, 'maybe', '-'],
  // the stems
  ...same(stem, ['thirteen', '13', '13 mm', 'about 13 millimeters'], '13'), [stem, 'for teen', '14'], ...same(stem, ['twelve and a half', '12.5', 'twelve point five'], '12.5'), [stem, '11.4', '11.4'], [stem, 'just over 12', '12'], [stem, 'seven', '7'], [stem, '12½', '12.5'], [stem, 'almost thirteen', '13'],
  ...same(stem, ['30', 'thirty', 'thirty two', 'two', 'twelve thirteen', 'about the same', 'not thirteen', 'under 12', 'bed 12', 'a hundred', 'twenty one'], '-'), [stem, 'no, twelve', 'fix twelve'], [stem, 'make that 11', 'fix 11'], [stem, 'skip', 'skip'],
  // the whole house said back
  ...same(review, ['save', 'Yes.', 'save it', 'yes, save it'], 'yes'), [review, 'no', 'no'], [{ ...review, change: true }, 'yes', '-'], [{ ...review, change: true }, 'save it', 'yes'], ...same(review, ['don’t save', 'uh huh'], '-'), [review, 'cherries lean', 'cherry:-1'],
  // words every page knows
  [lookA, 'what’s lush?', 'what Lush'], [lookA, 'what does bullish look like', 'what Bullish'], [up, 'what are suckers', 'what A'], [newA, 'what’s leaf mold', 'what leafMold'], [lookA, 'repeat', 'repeat'], [lookA, 'Scout, repeat', 'repeat'], [stem, 'back', 'back'],
  [where, 'go back', 'back'], [stem, 'hold on', 'wait'], [lookA, 'stop', 'stop'], [lookA, 'not sure', 'unsure'], [stem, 'scratch that', 'scratch'], [lookA, 'next', 'next'], [newA, 'what’s this', 'strange'], [newA, 'I don’t know what this is', 'strange'],
  // a problem, with as much of where and how much as was said
  [newA, 'thrips on the cherries by the door, a few', 'thrips b1|door|few'], [newA, 'Thrips, bed one, south, just a few', 'thrips b1|door|few'], [newA, 'split fruit bed 3 middle a few', 'cracking b3|middle|few'], [newA, 'end rot in bed two at the north end, patches', 'blossomEndRot b2|back|patches'],
  [newA, 'powdery mildew beds two and three at the back', 'powderyMildew b2+b3|back'], [newA, 'thrips in beds 2 to 4', 'thrips b2+b3+b4'], [newA, 'mildew', 'powderyMildew'], [newB, 'mildew on the cucumbers at the back', 'which mildew b1|back'], [newB, 'downy mildew', 'downyMildew'],
  [newA, 'spider mites everywhere', 'mites b1+b2+b3+b4|door+middle+back|widespread'], [newA, 'thrips and aphids bed 2, south, a few', 'thrips+aphids b2|door|few'], [newA, 'wilting plants bed 4 middle', 'wilt b4|middle'], [newA, 'gray mold', 'which graymold'],
  [newA, 'grey mould on the stems, bed 4', 'grayMold b4'], [newB, 'gray mold on the cucumbers at the back', 'grayMoldFruit b1|back'], [newB, 'crooked cucumbers', 'crooked b1'], [newA, 'septoria on the lower leaves, bed 4 at the back, patches', 'septoria b4|back|patches'],
  [newA, 'bacterial speck on the cherries', 'bactSpeck b1'], [newB, 'bacterial', 'bactSpot'], [newA, 'magnesium', 'yellowLower'], [newA, 'yellow between the veins', 'which interveinal'], [newA, 'potassium bed 4, tissue sample taken', 'kDef b4|||sample'], [newA, 'there’s a leak in bed 2, middle', 'leak b2|middle'],
  ...same(newA, ['nothing new', 'nope', 'that’s it', 'nothing'], 'none'), ...same(newA, ['the fan is loud', 'downy mildew', 'pale new leaves', 'bullish', 'thirteen', 'thrips in bed 9', 'thrips and downy mildew'], '-'), ...same(newB, ['late blight', 'boron', 'manganese', 'speck'], '-'),
  [{ ...newA, between: 'graymold' }, 'stems', 'grayMold'], [{ ...newA, between: 'graymold' }, 'on the fruit, bed 2', 'grayMoldFruit b2'], [{ ...newA, between: 'interveinal' }, 'the newest', 'feDef'], [{ ...newA, between: 'graymold' }, 'yes', '-'],
  [where, 'bed 1 by the door', 'at b1|door'], [where, 'bed three, in the middle, patches', 'at b3|middle|patches'], [where, 'back', 'at |back'], [where, 'bed for', 'at b4'], ...same(mid, ['the tape in bed 3 looks good'], '-'), ...same(soil, ['the tape is wet'], '-'), [soil, 'moist under the tape', 'moist'], [soil, 'dry by the emitter', 'dry'],
  [newA, 'aphids everywhere but bed 2', 'aphids b1+b3+b4|door+middle+back|widespread'], [newA, 'aphids everywhere except the cherries', 'aphids b2+b3+b4|door+middle+back|widespread'], ...same(newA, ['aphids everywhere, but bed 2 is the worst', 'aphids everywhere, but mostly in bed 2', 'aphids all over, bed 2 is the worst', 'thrips all over bed 4, mostly on the south end', 'aphids everywhere, bed 2 is the worst', 'bed 2 is clean but aphids everywhere else', 'thrips in bed 2 and aphids everywhere', 'bed 2 is clean but there’s aphids everywhere', 'every bed but bed 2 has aphids all over', 'thrips in bed 2 and aphids in bed 3', 'bed 2 has thrips, bed 3 has aphids', 'thrips in bed 2, aphids everywhere', 'a few thrips and lots of aphids in bed 2', 'in bed 2 thrips and aphids in bed 3', 'a few thrips at the south end of bed 2 and the north end of bed 3', 'thrips in bed 2, south, and bed 3, north', 'aphids in bed 2, bed 3 is clean', 'bed 2 has aphids but bed 3 is fine', 'aphids in every bed but bed 2', 'aphids in bed 2, none in bed 3', 'aphids in bed 2, bed 3 is okay', 'thrips or mites in bed 2', 'thrips in bed 2 or 3', 'aphids all over one plant', 'aphids all over the flowers', 'thrips were in bed 2, now they’re in bed 3', 'the south end of bed 2 and all of bed 3 have thrips'], '-'),
  ...same(newA, ['aphids in bed 3, one or two plants', 'aphids in bed 3, one or two'], 'aphids b3||few'), [newA, 'aphids in beds 2, 3 and 4', 'aphids b2+b3+b4'], [newA, 'a few aphids everywhere', 'aphids b1+b2+b3+b4|door+middle+back|few'], ...same(newA, ['aphids on the cherries and the tomatoes', 'aphids on the cherries and in bed 3', 'maybe aphids'], 'aphids'), [newA, 'aphids on the cherries in bed 1 and the tomatoes in bed 3', 'aphids b1+b3'], ...same(newA, ['looks good, but there’s thrips in bed 2', 'thrips in bed 2, it’s bad'], 'thrips b2'), [newA, 'there’s thrips in bed 2 and there’s some in bed 3', 'thrips b2+b3'], ...same(newA, ['thrips in beds 2 and 3, both ends', 'both ends of beds 2 and 3 have thrips'], 'thrips b2+b3|door+back'), [where, 'every bed but bed 2', '-'], [where, 'bed 2 south and bed 3 north', '-'], ...same(newA, ['thrips and aphids in bed 2', 'bed 2 has thrips and aphids', 'All right, thrips and aphids in bed 2'], 'thrips+aphids b2'), [newA, 'thrips in bed 2 and thrips in bed 3', 'thrips b2+b3'], [newA, 'bed 2 and bed 3 have aphids all over', 'aphids b2+b3|door+middle+back|widespread'],
  ...same(newA, ['aphids everywhere, but bed 2 is clean', 'aphids everywhere but bed 2 looks fine', 'aphids everywhere except bed 2, that one’s clean'], 'aphids b1+b3+b4|door+middle+back|widespread'), [newA, 'bed 4 has thrips all over, mostly the lower leaves', 'thrips b4|door+middle+back|widespread'], [newA, 'the south end of bed 4 has thrips all over', 'thrips b4|door|widespread'],
  ...same(newA, ['thrips all over bed 4, but bed 3 is clean', 'thrips all over in bed 4'], 'thrips b4|door+middle+back|widespread'), [newA, 'thrips all over bed 4, but only a few', 'thrips b4|door+middle+back|few'], [newA, 'thrips in bed 2 and all over bed 4', '-'], [newA, 'aphids everywhere at the south end of bed 2', 'aphids b2|door|widespread'], [newA, 'aphids all over the leaves in bed 3', 'aphids b3|door+middle+back|widespread'], [newA, 'aphids everywhere but the south end', 'aphids b1+b2+b3+b4|middle+back|widespread'], [newA, 'aphids all over the cherries, a few on bed 3', '-'], [newA, 'there’s aphids in bed 2, I need to spray', 'aphids b2'], [newA, 'bed 2 has aphids all over', 'aphids b2|door+middle+back|widespread'], ...same(open, ['the line is clear'], '-'), [newA, 'thrips all over bed 4', 'thrips b4|door+middle+back|widespread'], [newA, 'aphids everywhere on the cherries', 'aphids b1|door+middle+back|widespread'], [newA, 'aphids all over the whole house', 'aphids b1+b2+b3+b4|door+middle+back|widespread'], [where, 'bed too', 'at b2'], [where, 'beds two and for', 'at b2+b4'], [where, 'bed 3 too', 'at b3'], [where, 'bed 3 to the south', 'at b3|door'], [where, 'bed 3 for sure', 'at b3'], [newA, 'there’s thrips in bed 3 too', 'thrips b3'], [where, 'bed 2, both ends', 'at b2|door+back'], [where, 'bed 7', '-'], [where, 'beds 2-4', 'at b2+b3+b4'], [where, 'bed twenty-one', '-'], [whereB, 'bed 4', '-'],
  [much, 'a few', 'at ||few'], [much, 'most of the house', 'at ||widespread'], [much, 'patches', 'at ||patches'], [much, 'bed two', '-'], [much, 'aphids', 'aphids'], [muchB, 'patches, tissue sample taken', 'at ||patches|sample'],
  // seen before its page is reached
  [lookA, 'thrips on the cherries', 'thrips b1'], [stem, 'aphids, bed 2', 'aphids b2'],
  // water
  ...same(leaks, ['no', 'no leak', 'I don’t see one', 'all dry'], 'none'), [leaks, 'yes', 'found'], [leaks, 'yes, bed 2, south, the tape', 'found tape b2|door'], [leaks, 'not sure', 'unsure'], [kind, 'the fitting', 'fitting'], [kind, 'it’s the drip tape', 'tape'], [kind, 'the radio', '-'],
  [soil, 'dry', 'dry'], [soil, 'it holds a ball', 'moist'], [soil, 'not dry', '-'], [soil, 'dry, no wet', '-'],
  // a "no" that denies is never taken for the thing it denies, nor for a word put right
  ...same(leaks, ['No leaks here', 'no leaks today', 'I don’t see any leaks', 'nothing is leaking', 'I found nothing', 'it’s not leaking'], 'none'), ...same(leaks, ['no leak in bed 2', 'the drip tape looks good', 'the tape in bed 2 looks good', 'no leaks but a puddle', 'The drip looks good', 'Yes, it’s all dry', 'We fixed a leak in bed 2, south, the tape', 'there was a leak'], '-'),
  [leaks, 'the drip tape in bed 2 is leaking', 'found tape b2'], ...same(leaks, ['a leak in bed 2 and a puddle in bed 3', 'the tape leaks in bed 2 and the fitting in bed 3', 'a leak in bed 2, and I see aphids'], '-'), [leaks, 'leaks in bed 2 and bed 3', 'found b2+b3'], [leaks, 'No, there’s a leak in bed 2', 'fix theres a leak in bed 2'], [leaks, 'Actually, I see aphids', 'fix i see aphids'],
  ...same(newA, ['I don’t see any thrips', 'no thrips', 'it isn’t aphids', 'no more thrips', 'thrips last week', 'the thrips are gone', 'we treated the aphids', 'watch for aphids', 'order more thrips cards', 'I need to spray for mites', 'I released the ladybugs for the aphids'], '-'), [newA, 'aphids almost everywhere', 'aphids b1+b2+b3+b4|door+middle+back|widespread'], [newA, 'there were thrips in bed 2', 'thrips b2'], [newA, 'No, aphids', 'fix aphids'], [newA, 'more thrips in bed 2', 'thrips b2'], [newA, 'thrips in bed 2, not many', 'thrips b2||few'], [newA, 'no problems', 'none'], [lookA, 'no thrips today', '-'],
  [where, 'not bed 2', '-'], [{ ...newA, between: 'graymold' }, 'not the stems', '-'], [kind, 'not the tape', '-'],
  [at(A, 'done'), 'No, not yet', 'no'], [at(A, 'done'), 'Actually, no', 'no'], [move, 'No, not this week', 'no'], [move, 'No, drier beds', 'fix drier beds'], [review, 'No, not yet', 'no'], [review, 'Actually no', 'no'], [review, 'no, yes', '-'], [at(A, 'worked'), 'No, it didn’t work', 'didnt'], [at(A, 'worked'), 'no', 'didnt'], [at(A, 'worked'), 'No, balanced', 'fix balanced'],
  [mid, 'No wilting', 'firm'], ...same(mid, ['not firm', 'they didn’t droop', 'no longer limp', 'barely wilted'], '-'), [mid, 'they didn’t recover', 'limp'], [mid, 'No, flagged', 'fix flagged'],
  ...same(open, ['No more', 'I don’t see it any more', 'I don’t see any', 'it’s not there anymore', 'no sign of it', 'none left', 'no longer there'], 'gone'), ...same(open, ['It’s not gone', 'not better', 'no better', 'no worse', 'it didn’t spread', 'less but spreading', 'Almost gone', 'nearly gone', 'mostly gone', 'some of it’s gone'], '-'), [open, 'No, it’s worse', 'worse'], [open, 'No, still there', 'same'], [open, 'No, worse', 'fix worse'], [mid, 'No, they drooped', 'flagged'], ...same(open, ['pretty much gone', 'practically gone', 'gone except one', 'gone on the south end'], '-'), ...same(open, ['It’s all gone', 'yes, completely gone now', 'the leaf mold is gone'], 'gone'),
  [{ ...open, what: 'septoria leaf spot in bed four' }, 'No, the leaf mold is worse', 'fix the leaf mold is worse'], [{ ...open, what: 'septoria leaf spot in bed four' }, 'No, the septoria is worse', 'worse'], [mid, 'No, the full-size tomatoes drooped', 'fix the full size tomatoes drooped'], [mid, 'No, the cherries drooped', 'flagged'], [leaks, 'Okay, there’s a leak', 'found'], [up, 'next', 'next'],
  [open, 'more than last week', 'worse'], [open, 'a lot less', 'better'], [open, 'no change', 'same'], [open, 'more or less the same', 'same'],
  // the heat, and last week's problems
  [mid, 'flagged, back by evening', 'flagged'], [mid, 'firm all day', 'firm'], [mid, 'still limp', 'limp'], [mid, 'they drooped at noon', 'flagged'], [mid, 'fine', 'firm'], [mid, 'the fan is loud', '-'],
  [open, 'better', 'better'], [open, 'gone', 'gone'], [open, 'worse', 'worse'], [open, 'about the same', 'same'], [open, 'spreading', 'worse'], [open, 'hmm', '-'], [open, 'better or worse', '-'],
  // the rows
  [rows, 'all of them', 'rows 2.1,2.2,3.1,3.2'], [rows, 'bed 2 left and bed 3', 'rows 2.1,3.1,3.2'], [rows, 'all but bed 3', 'rows 2.1,2.2'], [rows, 'all the left rows', 'rows 2.1,3.1'], ...same(rows, ['all done on the left', 'everything on the left side'], 'rows 2.1,3.1'), [rows, 'all done, left', '-'], [rows, 'I did bed 3, two rows', 'rows 3.1,3.2'], [rows, 'All right, all done', 'rows 2.1,2.2,3.1,3.2'], [rows, 'bed 2 left, bed 3 left', 'rows 2.1,3.1'], [rows, 'bed 9', '-'], [rows, 'just the left row of bed 2', 'rows 2.1'], [rows, 'row two of bed 3', 'rows 3.2'], [{ ...rows, page: 'lowered' }, 'only bed 2', 'rows 2.1,2.2'], [{ ...rows, page: 'lowered' }, 'I did bed 2 and the left row of bed 3', 'rows 2.1,2.2,3.1'], [rows, 'bed 2 and also bed 3', 'rows 2.1,2.2,3.1,3.2'],
  ...same({ ...rows, page: 'lowered' }, ['bed 2 looks dry', 'the south end of bed 2 looks good', 'I need to weed bed 2', 'it was bed 2', 'they’re in bed 2 by the door', 'also down in bed 2', 'bed 2 has them too', 'I also found some in bed 2', 'I have bed 3 left to do', 'I still have to do bed 3', 'bed 3 still has to be done', 'just bed 3 left', 'just beds 2 and 3 left', 'all done, just bed 3 left', 'I did bed 2, just bed 3 left', 'I’m done with bed 2, only bed 3 left', 'there’s bed 3 left', 'bed 2 done and bed 3 left', 'I did bed 2, bed 3 left', 'all done, bed 3 left', 'only bed 3 left now', 'bed 3 left', 'one row of bed 2', 'bed 2 yes, bed 3 no', 'bed 2 or bed 3', 'bed 2 3', 'beds 2 and 3, but only the left row in bed 3', 'the left row in bed 2 and bed 3', 'bed 2 mostly', 'All right', 'did all but bed 3 left', 'bed 3 is left', 'they’re only in bed 3', 'in bed 3', 'I did half of bed 2'], '-'),
  ...[rows, { ...rows, page: 'lowered' }].flatMap(page => [...same(page, ['the left side of bed 2', 'just bed 2 left row'], 'rows 2.1'), ...same(page, ['I already did bed 2', 'we’ve done bed 2', 'just bed 2 so far', 'I did bed 2 yesterday', 'I did bed 2 this morning', 'it’s just bed 2', 'both rows in bed 2'], 'rows 2.1,2.2'), [page, 'bed 2 and bed 3 too', 'rows 2.1,2.2,3.1,3.2']]), [{ ...rows, page: 'lowered' }, 'yes', 'yes'], [{ ...rows, page: 'lowered' }, 'only some', 'some'], [{ ...rows, page: 'lowered' }, 'whitefly in bed 2', 'whitefly b2'], [rows, 'whitefly in bed 2', '-'],
  // the move
  [move, 'yes', 'yes'], [move, 'not this week', 'no'], [move, 'other ways', 'other'], [move, 'drier beds', 'way:drier'], [move, 'more fruit', 'way:more'], [move, 'beds', '-'],
  [at(A, 'worked'), 'it worked', 'worked'], [at(A, 'worked'), 'only partly', 'partly'], [at(A, 'worked'), 'it didn’t work', 'didnt'], [at(A, 'set'), 'they’re dropping', 'dropping'], [at(A, 'set'), 'no', '-'],
  [at(A, 'done'), 'yes', 'yes'], [at(A, 'done'), 'not yet', 'no'], [at(A, 'done'), 'all done', 'all'], [at(A, 'done'), 'none of them', 'none'],
  [at(A, 'todo'), 'Fix the south door', 'text Fix the south door'], [at(A, 'todo'), 'never mind', 'back'], [at(A, 'todo', { text: 'x' }), 'yes', 'yes'], [at(A, 'todo', { text: 'x' }), 'fix the door', '-'],
  [at(A, 'end', { next: 'House B' }), 'House B', 'yes'], [at(A, 'end', { next: 'House B' }), 'hey can you grab the hose', '-'],
  // the lab
  [at(A, 'lab', { kind: 'tissue' }), 'in range', 'in-range'], [at(A, 'lab', { kind: 'tissue' }), 'not low', '-'], [at(A, 'lab', { kind: 'disease' }), 'nothing clear', 'none'], [at(A, 'lab', { kind: 'disease' }), 'septoria', 'septoria'], [at(A, 'labfig'), '1.2, range 2 to 4', '[1.2,2,4]'], [at(A, 'labfig'), 'one point two, 2, 4', '[1.2,2,4]'], [at(A, 'labfig'), '3 and 4', '-'], [at(A, 'labfig'), 'Three hundred, two hundred, four hundred', '[300,200,400]'], [at(A, 'labfig'), 'Twenty-five, twenty, forty', '[25,20,40]'], [at(A, 'labfig'), 'three hundred and ten, between two hundred and four hundred', '[310,200,400]'],
  [at(A, 'labfig'), '1,200, range 900-1,500', '[1200,900,1500]'], [at(A, 'labfig'), 'point two five, point two to point five', '[0.25,0.2,0.5]'], ...same(at(A, 'labfig'), ['two fifty, three hundred, four hundred', 'two fifty, three hundred', 'two thousand, one, three', 'less than 1, 2, 4', '1.2.3, 2, 4', 'one two four'], '-')
];

let bad = 0;
const fail = (...words) => {
  bad++;
  console.log('  ✗', ...words);
};
for (const [q, said, want] of CASES) {
  const got = show(T.hear(q, said));
  if (got !== want) fail(`"${said}" on ${q.page}: ${want} was meant, and ${got} was taken`);
}
// a sentence she says without recording it first would start late, or be missing with no signal
const stock = new Set(T.stock());
for (const page of T.PAGES) {
  const q = { page, n: 0, look: 1, crop: 'cherry', jobs: ['Mend the tape'], ways: [{ id: 'a', label: 'A' }], what: 'x', way: 'x', where: 'x', job: 'x', sum: 'x', house: 'x', next: 'x', who: 'x', why: 'x' };
  for (const part of [...T.asks(q), ...T.asksAgain(q)]) if (typeof part === 'string' && !stock.has(part)) fail(`"${part}" on ${page} isn’t among the sentences recorded beforehand`);
  if (T.asksAgain(q).map(p => p.own || p).join(' ').length > T.asks({ ...q, first: true, inside: true }).map(p => p.own || p).join(' ').length + 24) fail(`the second asking on ${page} is longer than the first`);
}
for (const said of stock) if (!/[.?!]$/.test(said) || /\b(?:door|undefined|null|NaN)\b|--|—/.test(said)) fail(`"${said}" is no sentence for the ear`);
const of = CASES.length + stock.size;   // the phrases, and the sentences recorded beforehand
console.log(JSON.stringify({ passed: of - bad, of, failed: bad ? ['said above'] : [] }));
process.exit(bad ? 1 : 0);
