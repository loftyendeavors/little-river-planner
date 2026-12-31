/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * What every printed sheet is made of (#1310): letter pages with the day large at the top, the same small marks, and one way to the printer.
 *
 * A page is filled block by block, measured off the screen: a block that does not fit goes whole to the next page, and a heading goes
 * with what stands under it. A sheet's own file says what stands on it (js/nurserysheet.js); the Print window shows and prints it
 * (js/printcard.js).
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, { h, s } = UI;
  const fullDate = date => date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  const sprig = () => s('svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' }, s('path', { d: 'M9.4 19.5V8h1.2v11.500ZM10 9.500C7 6.500 7.600 2.500 10 .5c2.400 2 3 6 0 9ZM10 14.500c-4 .3-6.600-1.500-7.200-4.500 3.200-.4 6.200 1 7.200 4.500ZM10 14.500c4 .3 6.600-1.500 7.200-4.500-3.200-.4-6.200 1-7.200 4.500Z' }));
  const box = done => h('i.np-sheet-box', done ? s('svg', { viewBox: '0 0 12 12', 'aria-hidden': 'true' }, s('path', { d: 'M2.200 6.400l2.600 2.600 5-5.800' })) : null);
  const heading = (words, small, end) => h('div.np-sheet-head', h('h2', words), small ? h('span', small) : null, end ? h('span.np-sheet-end', end) : null);
  const sign = who => h('div.np-sheet-sign', [who, 'Date', 'Time'].map((w, i) => [h('span', w), h('i', { 'data-wide': !i })]));

  /**
   * What the grower shared with the crew on the jobs of one line, each note once and marked as the grower's words. items: [{ id, kind, who }]; who: the
   * job's bed or variety, said before a note that is not for all of the line.
   */
  function notes(items) {
    const { engine } = App.state, all = items.map(x => ({ who: x.who, text: root.LRFWeek.sharedOf(engine.planting(x.id), x.kind) })), texts = [...new Set(all.map(x => x.text))], one = new Set(all.map(x => x.who)).size === 1;
    return texts.filter(Boolean).map(text => `${one || texts.length === 1 ? '' : `${[...new Set(all.filter(x => x.text === text).map(x => x.who))].join(', ')}: `}“${text}”`);
  }
  const noteEl = (words, tag = 'small') => (words.length ? h(`${tag}.np-pr-note`, { dataset: { hook: 'sheet-note' } }, words.map(w => h('span', w))) : null);

  /** One report: its pages, all of one form, each filled until the next block would not fit. name: what the sheet is, over the day. title(iso): what stands in place of the day, for a sheet of more than one. */
  class Paper {
    constructor(host, { hook, form, name, title }) {
      Object.assign(this, { host, hook, form, name, title, farm: String((App.state.plan.settings || {}).farm || '').trim(), printed: new Date(), pages: [] });
    }
    /** A page for a day. It has a number from the start, as the line it stands on is part of what is measured; end() says the real one. */
    page(iso) {
      this.day = iso;
      const date = E.s2d(iso), number = h('span.np-sheet-n', 'Page 1'), body = h('div.np-sheet-body');
      const el = h('section.np-sheet', { dataset: { hook: this.hook, form: this.form, day: iso } },
        h('header', h('p', h('b', this.name), this.farm ? h('span.np-sheet-farm', sprig(), this.farm) : null, number), h('h1', this.title ? h('b', this.title(iso)) : [h('b', date.toLocaleDateString('en-US', { weekday: 'long' })), ` ${date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`])),
        body, h('footer', `${this.title ? '' : `For ${fullDate(date)}. `}Printed ${fullDate(this.printed)}, ${this.printed.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase()}`));
      this.host.append(el);
      this.pages.push({ number, body });
      this.body = body;
    }
    fits() {
      return this.body.scrollHeight <= this.body.clientHeight + 0.5;
    }
    /** Put a block on the page, or whole on the next. `settle` lays out what has to be measured first. `held`: it never starts a page alone. `under`: the heading said again where it goes over without it. */
    add(el, { settle, held, under } = {}) {
      this.body.append(el);
      if (settle) settle();
      if (this.fits() || this.body.children.length < 2) return;
      const with_ = [el];
      while (this.body.children.length > 1) {
        const last = this.body.children[this.body.children.length - 1 - with_.length];
        if (!last || !(last.classList.contains('np-sheet-head') || (held && with_.length === 1))) break;
        with_.unshift(last);
      }
      if (with_.length === this.body.children.length) return;   // it is all the page holds: a new page would not have more room
      for (const x of with_) x.remove();
      this.page(this.day);
      if (under && !with_[0].classList.contains('np-sheet-head')) this.body.append(heading(under, 'continued'));
      this.body.append(...with_);
    }
    /**
     * The lines of a list, laid out a page at a time, as each measuring costs a layout. A heading (.np-sheet-head) never ends a page, nor does a line with data-next, whose step the next line follows. settle(els): what has
     * to be measured first. under(headed): the blocks said again at the head of the next page; headed: it goes on with a heading of its own.
     */
    lines(els, { settle, under } = {}) {
      const { body } = this;
      body.append(...els);
      if (settle) settle(els);
      const end = body.getBoundingClientRect().bottom + 0.5, heads = el => el.classList.contains('np-sheet-head'), leads = el => heads(el) || el.hasAttribute('data-next');
      let n = els.findIndex(el => el.getBoundingClientRect().bottom > end);
      if (n < 0) return;
      while (n > 0 && leads(els[n - 1])) n--;
      if (!n && this.led === body) n = 1;   // a line higher than a page: a new page would not have more room
      const rest = els.slice(n);
      for (const el of rest) el.remove();
      if (!rest.length) return;
      this.page(this.day);
      this.led = this.body;
      if (under) this.body.append(...under(heads(rest[0])));
      this.lines(rest, { settle, under });
    }
    end() {
      this.pages.forEach((p, i) => p.number.replaceChildren(`Page ${i + 1} of ${this.pages.length}`));
      return this.pages.length;
    }
  }

  /** Lay pages out off the page, where they are measured at their printed size, and give them back. draw(host) puts them in. */
  function lay(draw) {
    const pages = h('div.np-sheets', { 'data-measure': true });
    document.body.append(pages);
    try {
      draw(pages);
    } finally {
      pages.remove();
    }
    pages.removeAttribute('data-measure');
    return pages;
  }
  /** The pages put into #printSheet, which is shown only while it prints; gives back their number. Drawn afresh, never copied from the screen: a tray's tones are found by an id of their own. */
  function prepare(draw) {
    let host = document.getElementById('printSheet');
    if (!host) {
      host = h('div', { id: 'printSheet' });
      document.body.append(host);
    }
    const pages = lay(draw);
    host.replaceChildren(pages);
    return pages.children.length;
  }
  function print(draw) {
    if (!prepare(draw)) return;
    const { classList } = document.body;
    classList.add('printing');
    const done = () => {
      classList.remove('printing');
      root.removeEventListener('afterprint', done);
    };
    root.addEventListener('afterprint', done);
    try {
      root.print();
    } catch (_) {
      UI.toast('Printing is not available in this view.');
    }
    setTimeout(done, 1500);
  }
  root.LRFPaper = { Paper, box, heading, sign, notes, noteEl, lay, prepare, print };
})(window);
