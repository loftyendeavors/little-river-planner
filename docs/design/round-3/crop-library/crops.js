// Every crop a farm seed catalog covers, at the level of crops (names only, gathered by hand), the commonest first in each group.
// = before a name: the planner's own library (js/library.js) has its growing figures today. Photos: ../../photos/<id>.webp, found by shoot.py (PHOTO).
const GROUPS=[
['Greens, stalks','=Head lettuce;=Kale;=Salad mix;=Spinach;=Arugula;=Swiss chard;=Salanova;=Little Gem;Bok choy;=Celery;Collards;=Microgreens;Asparagus;Mustard greens;Radicchio;Rhubarb;Mizuna;Tatsoi;Endive;Escarole;Artichokes;Chicory;Mâche;Cress;Claytonia;Sorrel;Dandelion greens;Purslane;Amaranth greens;Cardoon'],
['Roots, bulbs','=Carrots;=Onions;=Radishes;=Beets;=Potatoes;=Garlic;=Scallions;=Hakurei turnips;=Leeks;=Fennel;Shallots;Sweet potatoes;=Rainbow carrots;Turnips;Parsnips;Daikon;Rutabagas;Celery root;Ginger;Sunchokes;Horseradish;Salsify;Burdock'],
['Beans, corn, cabbages','=Bush beans;=Broccoli;=Cabbage;=Sweet corn;=Snap peas;=Cauliflower;=Kohlrabi;=Brussels sprouts;=Pole beans;Napa cabbage;Snow peas;Shelling peas;Mini broccoli;Romanesco;Edamame;Dry beans;Broccoli raab;Fava beans;Lima beans;Popcorn'],
['Tomatoes, squash','=Tomatoes;=Cherry tomatoes;=Peppers;=Cucumbers;=Summer squash;=Winter squash;=Eggplants;Hot peppers;Melons;Pumpkins;Paste tomatoes;=Pickling cucumbers;Grape tomatoes;Watermelons;=Asian eggplants;Okra;Tomatillos;Ground cherries;Seasoning peppers;Gourds'],
['Herbs, berries','=Basil;=Cilantro;=Parsley;=Dill;=Strawberries;=Raspberries;Mint;Chives;Thyme;Blueberries;=Blackberries;Oregano;Rosemary;Sage;Tarragon;Lavender;Chervil;Marjoram;Chamomile;Shiso;Lemon balm;Savory;Lemongrass;Garlic chives'],
['Flowers','=Zinnias;=Sunflowers;=Dahlias;=Snapdragons;=Tulips;=Cosmos;Lisianthus;=Stock;=Celosia;Marigolds;Strawflowers;Peonies;Statice;Sweet peas;Lilies;Ranunculus;Anemones;Gladiolus;Cornflowers;Rudbeckia;Yarrow;Scabiosa;Ammi;Daucus;Gomphrena;Eucalyptus;Larkspur;Delphinium;Foxglove;Dianthus;Nigella;Calendula;Nasturtiums;Poppies;Asters;Phlox;Callas']
].map(([g,s])=>[g,s.split(';').map(x=>({n:x.replace('=',''),has:x[0]=='='}))]);
const ALLC=GROUPS.flatMap(g=>g[1]);
