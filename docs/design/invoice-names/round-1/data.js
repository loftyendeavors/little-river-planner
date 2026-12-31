/* The made-up farm's 51 crops and units grown for sale, and one made-up order. planner: the crop's name in the plan. name: what the
   invoice would say. A bracket in a planner name is a note to the grower, so it is left off, or turned into a word where two crops need it. */
window.NAMES = {
  kinds: { veg: 'Vegetables', micro: 'Microgreens', flower: 'Flowers' },
  crops: [
    ['veg', 'Asian eggplant', 'Asian eggplant', 'lb', 'eggplant'], ['veg', 'Basil', 'Basil', 'lb', 'basil'], ['veg', 'Beets', 'Beets', 'bunch', 'beet'],
    ['veg', 'Blackberry (perennial stand)', 'Blackberries', 'lb', 'blackberry'], ['veg', 'Broccoli', 'Broccoli', 'lb', 'broccoli'],
    ['veg', 'Bush bean', 'Bush beans', 'lb', 'bean'], ['veg', 'Cabbage', 'Cabbage', 'head', 'cabbage'], ['veg', 'Carrots', 'Carrots', 'bunch', 'carrot'],
    ['veg', 'Celeriac', 'Celeriac', 'each', 'celeriac'], ['veg', 'Celery', 'Celery', 'head', 'celery'], ['veg', 'Cherry tomato', 'Cherry tomatoes', 'lb', 'cherry'],
    ['veg', 'Cilantro', 'Cilantro', 'bunch', 'cilantro'], ['veg', 'Cucumber (Snack)', 'Snack cucumbers', 'each', 'snack'],
    ['veg', 'Cucumber (trellised)', 'Cucumbers', 'lb', 'cucumber'], ['veg', 'Fennel', 'Fennel', 'each', 'fennel'], ['veg', 'Kale', 'Kale', 'bunch', 'kale'],
    ['veg', 'Kohlrabi', 'Kohlrabi', 'lb', 'kohlrabi'], ['veg', 'Leek', 'Leeks', 'each', 'leek'], ['veg', 'Lettuce', 'Lettuce', 'head', 'lettuce'],
    ['veg', 'Onion (bulb)', 'Onions', 'lb', 'onion'], ['veg', 'Pak Choi', 'Pak choi', 'each', 'pakchoi'], ['veg', 'Parsley', 'Parsley', 'bunch', 'parsley'],
    ['veg', 'Pepper', 'Peppers', 'lb', 'pepper'], ['veg', 'Pickling cucumber', 'Pickling cucumbers', 'lb', 'pickling'], ['veg', 'Potato', 'Potatoes', 'lb', 'potato'],
    ['veg', 'Radish', 'Radishes', 'bunch', 'radish'], ['veg', 'Raspberry (perennial stand)', 'Raspberries', 'lb', 'raspberry'],
    ['veg', 'Scallion', 'Scallions', 'bunch', 'scallion'], ['veg', 'Shallot', 'Shallots', 'lb', 'shallot'], ['veg', 'Spinach', 'Spinach', 'lb', 'spinach'],
    ['veg', 'Summer squash', 'Summer squash', 'lb', 'squash'], ['veg', 'Swiss chard', 'Swiss chard', 'bunch', 'chard'], ['veg', 'Tomato', 'Tomatoes', 'lb', 'tomato'],
    ['veg', 'Tomato (Bush)', 'Bush tomatoes', 'lb', 'bush'],
    ...['Amaranth', 'Chervil', 'Cress', 'Mizuna', 'Nasturtium', 'Shiso'].map(n => ['micro', 'Micro - ' + n, 'Micro ' + n.toLowerCase(), 'tray', 'micro']),
    ['flower', 'Anemone', 'Anemones', 'stem'], ['flower', 'Cosmos', 'Cosmos', 'stem'], ['flower', 'Crocosmia', 'Crocosmia', 'stem'], ['flower', 'Dahlia', 'Dahlias', 'stem'],
    ['flower', 'Freesia', 'Freesias', 'stem'], ['flower', 'Snapdragon', 'Snapdragons', 'stem', 'snapdragon'], ['flower', 'Statice', 'Statice', 'each'],
    ['flower', 'Stock', 'Stock', 'stem', 'stock'], ['flower', 'Sunflower (single-stem)', 'Sunflowers', 'stem'], ['flower', 'Yarrow', 'Yarrow', 'each'], ['flower', 'Zinnia', 'Zinnias', 'stem']
  ].map(([kind, planner, name, unit, photo]) => ({ kind, planner, name, unit, photo, short: planner.includes('(') })),
  /* crop, what the order service calls it today, variety, amount, price */
  order: [['Lettuce', 'Lettuce', 'Meadow Tide', 24, 2.75], ['Lettuce', 'Lettuce', 'Sable Sprite', 12, 2.75], ['Cucumber (trellised)', 'Cucumbers', '', 10, 2.25],
    ['Cherry tomato', 'Cherry tomatoes', '', 8, 6], ['Basil', 'Basil', '', 1.5, 12], ['Micro - Cress', 'Cress', '', 1, 18]]
};
