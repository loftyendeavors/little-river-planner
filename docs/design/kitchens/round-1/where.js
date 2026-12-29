/* Where the asks show beside the Kitchens page: on the crop's row of Forecast, in Loose ends, and the farm's phone number on its own page. */
(() => {
  const App = LRFApp, P = LRFParts, { h } = LRFUI;
  // Loose ends: a kitchen with something to answer is one of the things that need the grower
  const ends = LRFPanels.looseEnds;
  LRFPanels.looseEnds = (...a) => [{ key: 'kitchens', kind: 'needs', n: 2, name: 'Kitchens to answer', go: 'Answer', sign: 'orders', open() {}, items: () => [{ name: 'Marsh Table', detail: 'Asks for 5 crops', crop: 'carrot', open() {} }, { name: 'Guest Kitchen', detail: 'Asks for more lettuce', crop: 'lettuce_head', open() {} }] }, ...ends(...a)];
  LRFApp.state.ready && document.getElementById('settleBadge')?.lastElementChild?.replaceChildren('32');
  // Forecast: a word beside the crop's name until the ask is answered; it opens the kitchen that asks
  const ASKS = { carrot: 'Marsh Table', tomato_cherry: 'Marsh Table', basil: 'Marsh Table', fennel: 'Marsh Table', lettuce_head: 'Guest Kitchen' };
  const seen = new Set();
  window.kitMark = () => { for (const row of document.querySelectorAll('#hvWrap tr[data-crop]')) {
    const who = ASKS[row.dataset.crop], cell = row.querySelector('.np-fc-name > div');
    if (!who || !cell || seen.has(row.dataset.crop)) continue;
    seen.add(row.dataset.crop);
    cell.querySelector('.np-fc-by')?.remove();   // the ask leads; why the weeks are short is on the crop's own card
    cell.append(h('button.kit-mark', { type: 'button', title: `${who} asks for it` }, 'Asked'));
  } };
  // Your farm: the number a chef sees
  window.kitPhone = () => { const at = document.getElementById('farmName').closest('.np-farm-row');
    at.after(h('div.np-farm-row', h('label', { for: 'farmPhone' }, 'Phone, on the chef’s page'), h('input.np-set', { type: 'tel', id: 'farmPhone', style: { width: '216px' }, value: '508 555 0142' }))); };
})();
