// The rules of the Delivery days window (js/orderdays.js): which times it takes, and when it can be saved.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
const D = createRequire(import.meta.url)('../js/orderdays.js');
const t = (from,to) => ({from,to});
const rule = {days:[2,4,6],times:[t('07:30','09:00'),t('10:00','11:30')],by:'12:00',before:1};

test('a time is refused when it ends before it starts or overlaps another, and may start as another ends',() => {
  assert.equal(D.wrong(t('09:00','10:00'),rule.times),'');
  assert.ok(D.wrong(t('10:00','10:00'),[]));
  assert.match(D.wrong(t('08:45','09:30'),rule.times),/7:30 to 9 am/);
  assert.match(D.wrong(t('09:00','12:00'),rule.times),/10 to 11:30 am/);
});
test('a new time starts after the last one and stays inside the day',() => {
  assert.deepEqual(D.next(rule.times),t('11:30','13:00'));
  assert.deepEqual(D.next([]),t('08:00','09:30'));
  const late = D.next([t('22:00','23:45')]);
  assert.ok(late.from<late.to);
});
test('Save waits for a change, and for a time where a day is on',() => {
  const saves = (draft,was) => !!D.state(draft,was).save;
  assert.equal(saves(rule,rule),false);
  assert.equal(saves({...rule,days:[2]},rule),true);
  assert.equal(saves({...rule,days:[]},rule),true);
  assert.equal(saves({...rule,times:[]},rule),false);
  assert.equal(saves({days:[],times:[],by:'12:00',before:1},null),false);
});
