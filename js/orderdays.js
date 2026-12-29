/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Delivery days: a small window over Orders. The days the farm delivers, one list of times for every kitchen, and when orders close. */
(function(root) {
  'use strict';
  const DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const LONG = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const LAST = 95; // quarter hours in a day, from midnight
  const two = n => String(n).padStart(2,'0');
  const clock = q => two(Math.floor(q/4))+':'+two(q%4*15);
  const quarter = t => Math.min(LAST,Math.round((+t.slice(0,2)*60 + +t.slice(3))/15));
  const minutes = t => +t.slice(0,2)*60 + +t.slice(3);
  const figure = t => (+t.slice(0,2)%12 || 12)+(t.slice(3)==='00' ? '' : ':'+t.slice(3));
  const half = t => +t.slice(0,2)<12 ? 'am' : 'pm';
  const hour = t => t==='12:00' ? 'noon' : t==='00:00' ? 'midnight' : figure(t)+' '+half(t);
  const span = t => `${figure(t.from)}${half(t.from)===half(t.to) ? '' : ' '+half(t.from)} to ${figure(t.to)} ${half(t.to)}`;
  const ahead = n => n===0 ? 'the same day' : n===1 ? 'the day before' : n+' days before';
  const inOrder = times => [...times].sort((a,b)=>(a.from+a.to).localeCompare(b.from+b.to));
  const copy = rule => rule ? {days:[...rule.days],times:rule.times.map(t=>({...t})),by:rule.by,before:rule.before} : {days:[],times:[],by:'12:00',before:1};
  const written = d => JSON.stringify([[...d.days].sort(),inOrder(d.times).map(t=>[t.from,t.to]),d.by,d.before]);

  /** What keeps a time out of the list, in one line, or ''. others: the times it stands beside. */
  function wrong(time,others) {
    if (time.to<=time.from) return 'It has to end after it starts.';
    const met = others.find(t=>time.from<t.to && t.from<time.to);
    return met ? `It overlaps ${span(met)}.` : '';
  }
  /** The next time to offer: it starts when the last one ends, for an hour and a half, or in the morning where there is none. */
  function next(times) {
    const last = times.length ? Math.max(...times.map(t=>quarter(t.to))) : 32;
    const from = Math.min(last,LAST-1);
    return {from:clock(from),to:clock(Math.min(from+6,LAST))};
  }
  /** What a day window says before it can be saved: why Save waits, and what the choice means for a chef. */
  function state(draft,rule) {
    const changed = written(draft)!==written(copy(rule));
    if (!draft.days.length) {
      return !rule && !draft.times.length ? {changed,note:'Not set yet. Chefs choose any of the next 14 days.'} :
        {changed,save:changed,note:'No deliveries. Chefs can’t order.'};
    }
    if (!draft.times.length) return {changed,note:'Add a time for chefs to choose.'};
    return {changed,save:changed,note:''};
  }

  /** Opens the window. rule: what is saved now, or null. save(rule) keeps it and answers with what went wrong, or '', or { rule, note } where other days are saved by now. */
  function open(rule,save) {
    const P = root.LRFParts, h = root.LRFUI.h;
    const draft = copy(rule);
    const was = document.activeElement;
    let page = 'days', at = -1, time = null, close = null, failed = '', busy = false;
    const box = h('dialog.np.np-dialog.np-dd',{'aria-label':'Delivery days',oncancel:e=>{
      e.preventDefault();
      back();
    }});
    function shut() {
      if (busy) return;
      box.close();
      box.remove();
      if (was?.isConnected) was.focus();
    }
    function back() {
      if (page==='days') return shut();
      show('days');
    }
    function show(name) {
      page = name;
      paint();
      box.querySelector(name==='days' ? '.np-dd-days button' : '.np-dd-wheel')?.focus({preventScroll:true});
    }
    const top = words => h('header',page==='days' ? null : P.key('',back,{icon:'left',look:'white',label:'Back'}),h('h2',words),
      page==='days' ? P.key('',shut,{icon:'close',look:'white',label:'Close'}) : null);
    /** Five lines, the one that counts in the band. It is rolled, pressed or moved with the arrow keys. */
    function wheel(name,words,chosen,choose) {
      const lines = words.map((w,i)=>h('span',{role:'option',id:`dd-${name.replace(/\W/g,'')}-${i}`,'aria-selected':String(i===chosen),onclick:()=>roll(i)},w));
      const el = h('div.np-dd-wheel',{role:'listbox',tabindex:'0','aria-label':name,'aria-activedescendant':lines[chosen].id,onscroll:()=>settle(Math.round(el.scrollTop/lines[0].offsetHeight)),onkeydown:e=>{
        const step = {ArrowUp:-1,ArrowDown:1,PageUp:-4,PageDown:4}[e.key];
        if (!step) return;
        e.preventDefault();
        roll(Math.max(0,Math.min(words.length-1,chosen+step)));
      }},lines);
      function settle(i) {
        if (i===chosen || !lines[i]) return;
        lines[chosen].setAttribute('aria-selected','false');
        lines[i].setAttribute('aria-selected','true');
        el.setAttribute('aria-activedescendant',lines[i].id);
        chosen = i;
        choose(i);
      }
      function roll(i) {
        settle(i);
        el.scrollTop = i*lines[0].offsetHeight;
      }
      el.rest = () => {
        el.scrollTop = chosen*lines[0].offsetHeight;
      };
      return el;
    }
    const go = (words,press,on,more) => P.key(words,press,{look:on ? 'go' : 'pale',big:true,shut:!on,...more});
    function daysPage() {
      const s = state(draft,rule);
      return [top('Delivery days'),
        h('div.np-dd-days',{role:'group','aria-label':'Days you deliver'},DAYS.map((d,i)=>h('button',{type:'button','aria-label':LONG[i],'aria-pressed':String(draft.days.includes(i+1)),onclick:e=>{
          draft.days = draft.days.includes(i+1) ? draft.days.filter(x=>x!==i+1) : [...draft.days,i+1].sort();
          failed = '';
          paint();
          box.querySelectorAll('.np-dd-days button')[i].focus();
        }},d))),
        h('div.np-dd-tray',draft.times.map((t,i)=>h('button',{type:'button',dataset:{hook:'dd-time'},onclick:()=>{
          at = i;
          time = {...t};
          show('time');
        }},span(t))),
        draft.times.length<12 ? h('button.np-dd-add',{type:'button',dataset:{hook:'dd-add'},onclick:()=>{
          at = -1;
          time = next(draft.times);
          show('time');
        }},P.icon('plus'),'Add a time') : null),
        h('div.np-dd-tray',h('button.np-dd-close',{type:'button',dataset:{hook:'dd-close'},onclick:()=>{
          close = {by:draft.by,before:draft.before};
          show('close');
        }},'Orders close at ',h('b',`${hour(draft.by)}, ${ahead(draft.before)}`))),
        h('p.np-dd-note',{role:'status','data-bad':!!failed},failed || s.note),
        h('footer',go('Save',keep,s.save && !busy,{hook:'dd-save'}))];
    }
    async function keep() {
      busy = true;
      paint();
      const answer = await save({days:[...draft.days],times:inOrder(draft.times),by:draft.by,before:draft.before});
      busy = false;
      failed = answer?.note || answer;
      if (answer?.note) {
        rule = answer.rule;
        Object.assign(draft,copy(rule));
      }
      if (failed) return paint();
      shut();
    }
    function timePage() {
      const others = draft.times.filter((_,i)=>i!==at);
      const names = Array.from({length:LAST+1},(_,q)=>hour(clock(q)).replace('noon','12 pm').replace('midnight','12 am'));
      const note = h('p.np-dd-note',{role:'status'});
      const done = go('Save',()=>{
        draft.times = inOrder([...others,time]);
        failed = '';
        show('days');
      },true,{hook:'dd-done'});
      const look = () => {
        const why = wrong(time,others);
        note.textContent = why;
        done.disabled = !!why;
        done.dataset.look = why ? 'pale' : 'go';
      };
      look();
      const side = (name,part) => wheel(name,names,quarter(time[part]),q=>{
        time[part] = clock(q);
        look();
      });
      return [top('Delivery time'),h('div.np-dd-wheels',side('Starts','from'),h('em','to'),side('Ends','to')),note,
        h('footer',at<0 ? null : P.key('Remove',()=>{
          draft.times = others;
          failed = '';
          show('days');
        },{look:'quiet',big:true,hook:'dd-remove'}),done)];
    }
    function closePage() {
      const hours = Array.from({length:24},(_,n)=>two(n)+':00');
      const befores = Array.from({length:8},(_,n)=>n);
      return [top('Orders close'),h('div.np-dd-wheels',{'data-close':true},
        wheel('Hour',hours.map(hour),Math.min(23,Math.round(minutes(close.by)/60)),i=>{ close.by = hours[i]; }),
        wheel('Day',befores.map(ahead),close.before,i=>{ close.before = i; })),h('p.np-dd-note'),
        h('footer',go('Save',()=>{
          Object.assign(draft,close);
          failed = '';
          show('days');
        },true,{hook:'dd-done'}))];
    }
    function paint() {
      box.replaceChildren(...(page==='time' ? timePage() : page==='close' ? closePage() : daysPage()));
      box.dataset.page = page;
      for (const el of box.querySelectorAll('.np-dd-wheel')) el.rest();
    }
    document.body.append(box);
    box.addEventListener('click',e=>{
      const r = box.getBoundingClientRect(), out = e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom;
      if (e.target===box && out) shut();
    });
    box.showModal();
    show('days');
  }

  root.LRFOrderDays = {open,span,wrong,next,state};
  if (typeof module!=='undefined') module.exports = root.LRFOrderDays;
})(typeof window==='undefined' ? globalThis : window);
