/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — crop guide data (#495).
   Data only: what each crop needs, how it is read and how it is steered, with a source, review date and kind on every figure.
   No logic, no screen, no saved data. Units are the farm's: °F, %, g/m³, mm, hours, days.
   Kinds:
     - 'sourced': published figure from a named source (carries boolean `opened`: false when read only through a summary)
     - 'owner': a rule or figure the farm set for itself
     - 'starting': starting value with no published page behind it
     - 'learned': learned from the farm's own records
   Anything that can send to a controller refuses figures with `kind: 'starting'` or `opened: false`. */
(function (root) {
  'use strict';

  const KINDS = {
    sourced: 'sourced',
    owner: "owner's",
    starting: 'starting value',
    learned: 'learned here'
  };

  const SOURCES = {
    ontario836c: {
      name: 'Ontario 836C (2026)',
      url: 'https://ongreenhousevegetables.ca/wp-content/uploads/2026/05/OMAFA_PUB-836C_EN_AODA.pdf'
    },
    nevgTomato: {
      name: 'New England guide (tomato)',
      url: 'https://nevegetable.org/crops/tomato-greenhouse-and-high-tunnel'
    },
    nederhoff2021: {
      name: 'Nederhoff, NZ Grower, May 2021',
      url: 'https://www.tomatoesnz.co.nz/dmsdocument/198-light-balance-pubished-may-2021-nzgrower'
    },
    albertaTomato: {
      name: 'Alberta commercial greenhouse tomato production',
      url: 'https://www.alberta.ca/commercial-greenhouse-tomato-production'
    },
    vendorHumidity: {
      name: 'A greenhouse control vendor\'s published guidance on humidity'
    },
    greenhouseCanadaTomato: {
      name: 'Greenhouse Canada, tomato plant signals',
      url: 'https://www.greenhousecanada.com/understanding-tomato-plant-signals-and-making-decisions-for-better-productivity/'
    },
    shamshiri2018: {
      name: 'Short et al. in Shamshiri 2018',
      url: 'https://ars.usda.gov/ARSUserFiles/20200500/Pubs%202018/Shamshiri2018%20-%20review%20optimum%20microclimate%20greenhouse.pdf'
    },
    albertaPepper: {
      name: 'Alberta production of sweet bell peppers',
      url: 'https://www.alberta.ca/production-of-sweet-bell-peppers'
    },
    nevgPepper: {
      name: 'New England guide (pepper)',
      url: 'https://nevegetable.org/crops/pepper'
    },
    purdueCucumber: {
      name: 'Purdue ID-521-W (greenhouse cucumber)',
      url: 'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/id-521-w.html'
    },
    psuCucumber: {
      name: 'Penn State high tunnel cucumbers',
      url: 'https://extension.psu.edu/growing-cucumbers-in-high-tunnels'
    },
    missouriCucumber: {
      name: 'Missouri State high tunnel cucumber (Patrick Byers)',
      url: 'https://ag.missouristate.edu/StateFruit/_Files/GHHT_HTCucumber_PatrickByers.pdf'
    },
    uvmHeat: {
      name: 'UVM Extension high tunnel heat stress',
      url: 'https://blog.uvm.edu/commhort/high-and-hot-managing-heat-stress-in-high-tunnels/'
    },
    water316: {
      name: 'Grodan; a greenhouse control vendor\'s published guidance (issue #316)',
      url: 'https://github.com/loftyendeavors/little-river-planner/issues/316'
    },
    fao56Tables: {
      name: 'FAO-56 (Irrigation and Drainage Paper 56, Tables 11, 12 and 22)'
    },
    tomatoTop: {
      name: 'Produce Grower, "Tomatoes 101, part II"; CropKing'
    },
    uconnUmdEdema: {
      name: 'UConn EXT035 and UMD (edema)'
    },
    usuInraeRoots: {
      name: 'INRAE ephytia and USU (roots on stems)',
      url: 'https://ephytia.inrae.fr/en/Contents/view/5354'
    },
    msuBullish: {
      name: 'MSU P2364 (bullish)'
    },
    umassUgaLeafRoll: {
      name: 'UMass and UGA (leaf roll)'
    },
    umdBer: {
      name: 'UMD (blossom-end rot)'
    },
    ufIfasCracking: {
      name: 'UF/IFAS (cracking)'
    },
    msuUfCatface: {
      name: 'MSU P2975 and UF/IFAS (catfacing)'
    },
    umassNcsuBlotchy: {
      name: 'UMass and NCSU (blotchy ripening)'
    },
    ufIfasHydroponic: {
      name: 'UF/IFAS HS796 (hydroponic tomatoes, "a suitable base" for cucumbers and peppers)',
      url: 'https://ask.ifas.ufl.edu/publication/CV216/pdf'
    },
    ohioHydroponic: {
      name: 'Ohio State HYG-1437 (hydroponic tomato feed)',
      url: 'https://ohioline.osu.edu/factsheet/HYG-1437'
    },
    issue349: {
      name: 'Disease risk notes (issue #349)'
    },
    umdThrips: {
      name: 'UMD Extension (thrips in greenhouse and high tunnel vegetables, 2021)',
      url: 'https://extension.umd.edu/resource/thrips-damage-greenhouse-and-high-tunnel-vegetables-widespread-and-serious-year-2021'
    },
    uconnUmassScouting: {
      name: 'UConn and UMass Extension (scouting vegetable bedding plants and transplants)',
      url: 'https://ipm.cahnr.uconn.edu/scouting-guidelines-and-biological-control-options-for-vegetable-bedding-plants-and-transplants/'
    },
    umassIpmScouting: {
      name: 'UMass Extension (greenhouse IPM scouting and decision making)',
      url: 'https://www.umass.edu/agriculture-food-environment/greenhouse-floriculture/fact-sheets/ipm-scouting-decision-making'
    },
    ucIpmRussetMite: {
      name: 'UC IPM (tomato russet mite)',
      url: 'https://ipm.ucanr.edu/agriculture/tomato/tomato-russet-mite/'
    },
    umassRussetMite: {
      name: 'UMass Extension (tomato russet mite)',
      url: 'https://www.umass.edu/agriculture-food-environment/vegetable/fact-sheets/tomato-russet-mite'
    },
    uconnBroadMites: {
      name: 'UConn Extension (broad mites and cyclamen mites on greenhouse crops)',
      url: 'https://ipm-cahnr.media.uconn.edu/wp-content/uploads/sites/3216/2023/10/2023broadmitescyclamenmitesfinal.pdf'
    },
    ucIpmLeafminers: {
      name: 'UC IPM (tomato preharvest pests)',
      url: 'https://ipm.ucanr.edu/PMG/C783/m783hpothrpests.html'
    },
    umassPowderyMildew: {
      name: 'UMass Extension (powdery mildew of tomato family crops)',
      url: 'https://www.umass.edu/agriculture-food-environment/vegetable/fact-sheets/solanaceous-powdery-mildew'
    },
    johnnysPruning: {
      name: 'Johnny’s Selected Seeds (greenhouse tomato trellising and pruning)',
      url: 'https://www.johnnyseeds.com/on/demandware.static/-/Library-Sites-JSSSharedLibrary/default/dw0e629322/assets/information/tomatoes-greenhouse-pruning-string-trellis-instructions.pdf'
    },
    umassHornworm: {
      name: 'UMass Extension (tomato hornworm)',
      url: 'https://www.umass.edu/agriculture-food-environment/vegetable/fact-sheets/tomato-hornworm'
    },
    ncsuSeptoria: {
      name: 'NC State Extension (Septoria leaf spot of tomato)',
      url: 'https://content.ces.ncsu.edu/septoria-leaf-spot-of-tomato'
    },
    umnTomatoLeafSpot: {
      name: 'UMN Extension (tomato leaf spot diseases)',
      url: 'https://extension.umn.edu/plant-diseases/tomato-leaf-spot-diseases'
    },
    umassTomatoBlights: {
      name: 'UMass Extension (recognizing tomato blights)',
      url: 'https://www.umass.edu/agriculture-food-environment/vegetable/fact-sheets/recognizing-tomato-blights'
    },
    msuBacterialSpeckSpot: {
      name: 'MSU Extension P3361 (bacterial speck and bacterial spot in tomatoes)',
      url: 'https://extension.msstate.edu/publications/bacterial-speck-and-bacterial-spot-tomatoes'
    },
    umnBacterialSpot: {
      name: 'UMN Extension (bacterial spot of tomato and pepper)',
      url: 'https://extension.umn.edu/disease-management/bacterial-spot-tomato-and-pepper'
    },
    unhTswv: {
      name: 'UNH Extension (tomato spotted wilt virus)',
      url: 'https://extension.unh.edu/node/16077'
    },
    umdTswv: {
      name: 'UMD Extension (tomato spotted wilt virus in field tomatoes)',
      url: 'https://extension.umd.edu/resource/tomato-spotted-wilt-virus-found-field-tomatos'
    },
    uconnTomatoFoliar: {
      name: 'UConn Extension (foliar diseases on greenhouse tomatoes)',
      url: 'https://ipm.cahnr.uconn.edu/foliar-diseases-on-greenhouse-tomatoes/'
    },
    umassGhostSpot: {
      name: 'UMass Extension (greenhouse tomato ghost spot, Botrytis)',
      url: 'https://www.umass.edu/agriculture-food-environment/greenhouse-floriculture/photos/greenhouse-tomato-ghost-spot-botrytis'
    },
    ctCaesGrayMold: {
      name: 'CT CAES (gray mold of tomato, 2020)',
      url: 'https://portal.ct.gov/-/media/caes/documents/publications/fact_sheets/plant_pathology_and_ecology/2020/gray-mold-of-tomato-(1).pdf'
    },
    ufIfasBacterialCanker: {
      name: 'UF/IFAS U-Scout (tomato bacterial canker)',
      url: 'https://plantpath.ifas.ufl.edu/u-scout/tomato/bacterial-canker.html'
    },
    umnPithNecrosis: {
      name: 'UMN Extension (pith necrosis of tomato)',
      url: 'https://extension.umn.edu/diseases/pith-necrosis-tomato'
    },
    umassPithNecrosis: {
      name: 'UMass Extension (tomato pith necrosis)',
      url: 'https://www.umass.edu/agriculture-food-environment/vegetable/fact-sheets/tomato-pith-necrosis'
    },
    msuGreenhouseTomatoDiseases: {
      name: 'MSU Extension (diseases and abiotic problems of greenhouse tomatoes)',
      url: 'https://extension.msstate.edu/agriculture/crops/commercial-horticulture/greenhouse-tomatoes/diseases-and-abiotic-problems-greenhouse-tomatoes'
    },
    umnAngularLeafSpot: {
      name: 'UMN Extension (angular leaf spot)',
      url: 'https://extension.umn.edu/diseases/angular-leaf-spot'
    },
    albertaCucumberReading: {
      name: 'Alberta Agriculture (reading the cucumber plant)',
      url: 'https://www1.agric.gov.ab.ca/$department/deptdocs.nsf/ba3468a2a8681f69872569d60073fde1/273bb2c6e458857287256beb005a8d85!OpenDocument'
    },
    umassKeyNutrients: {
      name: 'UMass Extension (key to identifying nutrient disorders of greenhouse crops, 2016)',
      url: 'https://ag.umass.edu/sites/ag.umass.edu/files/fact-sheets/pdf/16febkeynutrientdisordersgnjue.pdf'
    },
    nswCucumberNutrition: {
      name: 'NSW DPI (greenhouse cucumber nutrition)',
      url: 'https://www.dpi.nsw.gov.au/agriculture/horticulture/greenhouse/pests,-diseases-and-disorders/cucumber-nutrition'
    },
    umassOutlineNutrients: {
      name: 'UMass Extension (identifying nutrient disorders of greenhouse crops, 2016)',
      url: 'https://ag.umass.edu/sites/ag.umass.edu/files/fact-sheets/pdf/16feboutlinenutrientdisordersgnjue.pdf'
    },
    greenhouseCanadaCucumberCa: {
      name: 'Greenhouse Canada (signs your greenhouse cucumbers need calcium, 2020)',
      url: 'https://www.greenhousecanada.com/signs-your-greenhouse-cucumbers-need-calcium'
    },
    msuTomatoTroubles: {
      name: 'MSU Extension P2975 (tomato troubles: common problems with tomatoes)',
      url: 'https://extension.msstate.edu/publications/tomato-troubles-common-problems-tomatoes'
    },
    ucTomatoProblems: {
      name: 'UC ANR (tomato problems)',
      url: 'https://ucanr.edu/node/163995'
    },
    umdTomatoFruitDisorders: {
      name: 'UMD Extension (physiological disorders of tomato fruit)',
      url: 'https://extension.umd.edu/agnr.umd.edu/sites/extension.umd.edu/files/2021-06/PhysiologicalDisordersTomatoFruit.pdf'
    },
    ncsuPeetTomatoDisorders: {
      name: 'NC State, M.M. Peet (physiological disorders in tomato fruit development, 2009)',
      url: 'https://ccfruitandnuts.ucanr.edu/sites/default/files/2018-11/294661.pdf'
    },
    iastateTomatoDisorders: {
      name: 'Iowa State Extension (tomato diseases and disorders)',
      url: 'https://hortnews.extension.iastate.edu/1997/7-18-1997/tomdis.html'
    },
    udelCucumberDisorders: {
      name: 'University of Delaware Weekly Crop Update (fruit and fruiting disorders in summer squash and cucumbers)',
      url: 'https://sites.udel.edu/weeklycropupdate/?p=10778'
    },
    umnVegUpdate2023: {
      name: 'UMN Extension (weekly vegetable update, July 2023)',
      url: 'https://blog-fruit-vegetable-ipm.extension.umn.edu/2023/07/weekly-vegetable-update-752023.html'
    }
  };

  const crops = {
    tomato: {
      name: 'Tomato',
      climate: {
        mean24: {
          label: '24-hour average',
          value: { dull: [64, 65], bright: [72, 75] },
          unit: '°F',
          source: ['nederhoff2021', 'ontario836c'],
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        night: {
          label: 'Night',
          value: { dull: [62, 63], bright: [64, 65] },
          unit: '°F',
          source: ['ontario836c', 'nevgTomato'],
          sourceDetail: 'Ontario 836C, Table 2 (17 and 18 °C); New England guide',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        dayHeat: {
          label: 'Day, heat to',
          value: { dull: 66, bright: 70 },
          unit: '°F',
          source: ['ontario836c'],
          sourceDetail: 'Table 2 (19 and 21 °C)',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        dayVent: {
          label: 'Day, vent at',
          value: { dull: 70, bright: 75 },
          unit: '°F',
          source: ['ontario836c'],
          sourceDetail: 'Table 2 (21 and 24 °C)',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        dayAir: {
          label: 'Day air to expect',
          value: { dull: [66, 70], bright: [75, 80] },
          unit: '°F',
          source: ['nevgTomato', 'shamshiri2018'],
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        leanStep: {
          label: 'Day step per lean',
          value: 3,
          unit: '°F',
          source: ['nevgTomato'],
          sourceDetail: 'Toward fruit, day-night spread raised up to 9 °F (three steps of 3); toward leaf, day lowered and never under dull vent-at',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        paceStep: {
          label: '24-hour average moves by',
          value: [2, 3],
          unit: '°F',
          source: ['albertaTomato'],
          sourceDetail: '2 to 3 °F at a time',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        coolStep: {
          label: 'Cooler day and night, a move',
          value: 2,
          unit: '°F',
          source: ['albertaTomato'],
          sourceDetail: 'The low end of 2 to 3 °F at a time',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        }
      },
      bounds: {
        flowerFloor: {
          label: 'Never under, with flowers',
          value: 60,
          unit: '°F',
          source: ['nevgTomato'],
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        dayFloweringMin: {
          label: 'Day once flowering',
          value: 64,
          unit: '°F',
          source: ['ontario836c'],
          sourceDetail: 'Not under 64 °F',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        flowerDrop: {
          label: 'Flowers drop',
          value: [55, 95],
          unit: '°F',
          source: ['nevgTomato'],
          sourceDetail: 'Under 55 or over 95 °F',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        blossomSunInjury: {
          label: 'Blossoms injured in strong sun',
          value: 84,
          unit: '°F',
          source: ['ontario836c'],
          sourceDetail: 'Over 84 °F',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        dayCeiling: {
          label: 'Day air ceiling',
          value: 85,
          unit: '°F',
          source: ['nevgTomato'],
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        rootZone: {
          label: 'Root zone',
          value: { min: 61, best: [64, 70] },
          unit: '°F',
          source: ['ontario836c'],
          sourceDetail: 'At least 61 °F, best 64 to 70 °F',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        }
      },
      humidity: {
        aimRh: {
          label: 'Aim relative humidity',
          value: [75, 85],
          unit: '%',
          source: ['albertaTomato', 'ontario836c'],
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        aimHd: {
          label: 'Aim humidity deficit',
          value: [3, 7],
          unit: 'g/m³',
          source: ['albertaTomato', 'ontario836c'],
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        minHd: {
          label: 'Floor, any hour',
          value: 3,
          unit: 'g/m³',
          source: ['vendorHumidity'],
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        maxRh: {
          label: 'Never held over',
          value: 90,
          unit: '%',
          source: ['nevgTomato'],
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        }
      },
      stages: {
        settle: {
          label: 'Settling in',
          value: { start: [73, 77], holdDays: [1, 2], stepDownPerDay: 2, endTemp: 66 },
          unit: '°F',
          source: ['ontario836c'],
          sourceDetail: '73 to 77 °F for 1 to 2 days, then 2 °F a day down to 66, day and night alike',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        }
      },
      plant: {
        measure: 'headMm',
        paceField: 'newClusters',
        stem: {
          label: 'Stem, 6 in below the tip, balanced',
          value: [10, 12],
          unit: 'mm',
          source: ['nevgTomato', 'ontario836c'],
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        tolerance: {
          label: 'Head thickness tolerance around variety normal',
          value: 1,
          unit: 'mm',
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        },
        matureLeaves: {
          label: 'Mature leaves target',
          value: 18,
          unit: 'leaves',
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        },
        paceTarget: {
          label: 'Pace',
          value: { leavesPerWeek: 3, trussesPerWeek: 1 },
          unit: 'per week',
          source: ['greenhouseCanadaTomato'],
          sourceDetail: '3 leaves and 1 truss a week',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        paceTolerance: {
          label: 'Pace tolerance around variety normal',
          value: 0.5,
          unit: 'clusters/week',
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        }
      },
      water: {
        depletionP: {
          label: 'Share of available water before it slows',
          value: { p: 0.40, refEtcMm: 5, slope: 0.04 },
          unit: 'share',
          source: ['fao56Tables'],
          sourceDetail: 'Table 22: 0.40 at 5 mm a day, 0.04 more for each mm less',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        kc: {
          label: 'Crop coefficient (Kc) and stage days',
          value: { ini: 0.6, mid: 1.15, trellisedMid: 1.2, end: 0.8, stages: [30, 40, 40, 25] },
          unit: 'Kc / days',
          source: ['fao56Tables'],
          sourceDetail: 'Table 12 (end 0.70 to 0.90: middle; footnote 2 for vines trained 1.5 to 2 m up) and Table 11',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        lastRunHours: {
          label: 'Last watering before sunset',
          value: { soil: 4, bag: 2 },
          unit: 'hours',
          source: ['water316'],
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        leanShiftHours: {
          label: 'Watering time shift per lean direction',
          value: 1,
          unit: 'hours',
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        },
        heat: {
          label: 'Extra water on hot days',
          value: [[85, 0.2], [95, 0.3]],
          unit: '°F / share',
          source: 'A greenhouse control vendor (trial figure, issue #316)',
          checked: '2026-12-15',
          kind: 'starting'
        },
        fullSizeDays: {
          label: 'Days to full canopy water use',
          value: 56,
          unit: 'days',
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        },
        rootDepth: {
          label: 'Full root depth under drip',
          value: 1.5,
          unit: 'ft',
          source: 'Starting value for drip beds, no source',
          sourceDetail: 'Shallower than FAO-56 Table 22 (2.3 to 4.9 ft): check by digging beside a drip line; grows from 0.5 ft at planting to full depth by end of development',
          checked: '2026-12-26',
          kind: 'starting'
        }
      },
      feed: {
        schedule: {
          label: 'Feed recipe schedule',
          value: [
            { from: 'planting', recipe: 'grow' },
            { from: 'firstFruitSet', recipe: 'fruit' }
          ],
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        },
        aim: {
          label: 'Feed at the dripper in bags',
          value: [
            { N: [70, 90], P: [47, 50], K: [120, 144], Ca: [144, 150], Mg: [40, 60], S: [50, 50] },
            { N: [100, 120], P: [47, 50], K: [150, 350], Ca: [150, 160], Mg: [40, 60], S: [50, 60] },
            { N: [150, 190], P: [47, 50], K: [200, 350], Ca: [150, 200], Mg: [50, 60], S: [60, 60] }
          ],
          unit: 'ppm',
          source: ['ufIfasHydroponic', 'ohioHydroponic'],
          sourceDetail: 'Lowest to highest of the two published recipes, as elements in the water at the plant; for bags, where the feed is the whole diet',
          checked: '2026-12-28',
          kind: 'sourced',
          opened: true
        },
        aimDays: {
          label: 'Days from planting each feed starts',
          value: [0, 14, 35],
          unit: 'days',
          source: 'Starting value: the recipes go by cluster, taken as one a week with the first open at planting',
          checked: '2026-12-28',
          kind: 'starting'
        }
      },
      levers: {
        byMethod: {
          label: 'Steering levers by growing medium',
          value: {
            soil: ['climate', 'water-timing'],
            bag: ['climate', 'water', 'feed']
          },
          source: 'The planner’s farm model (#441)',
          checked: '2026-12-15',
          kind: 'owner'
        }
      },
      end: {
        topDays: {
          label: 'Top plants before crop ends',
          value: 42,
          unit: 'days',
          source: ['tomatoTop'],
          sourceDetail: '4 to 6 weeks before the crop ends',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        }
      }
    },

    pepper: {
      name: 'Pepper',
      climate: {
        night: {
          label: 'Night',
          value: { dull: 61, bright: 63 },
          unit: '°F',
          source: ['albertaPepper'],
          sourceDetail: 'Nights reaching 16 to 17 °C',
          checked: '2026-12-14',
          kind: 'sourced',
          opened: true
        },
        dayVent: {
          label: 'Day, vent at',
          value: { dull: 70, bright: 75 },
          unit: '°F',
          source: ['albertaPepper'],
          sourceDetail: 'Day of 21 °C; most greenhouse vegetables grow best at 20 to 24 °C by day',
          checked: '2026-12-14',
          kind: 'sourced',
          opened: true
        },
        leanStep: {
          label: 'Day step per lean',
          value: 0,
          unit: '°F',
          source: ['albertaPepper'],
          sourceDetail: 'No DIF step given: source steers peppers by fruit load and 24-hour average',
          checked: '2026-12-14',
          kind: 'sourced',
          opened: true
        },
        paceStep: {
          label: '24-hour average moves by',
          value: 1,
          unit: '°F',
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        },
        nightStep: {
          label: 'Warmer nights, a move',
          value: 3,
          unit: '°F',
          source: 'Starting value, no source',
          checked: '2026-12-23',
          kind: 'starting'
        },
        coolStep: {
          label: 'Cooler day and night, a move',
          value: 3,
          unit: '°F',
          source: 'Starting value, no source',
          checked: '2026-12-23',
          kind: 'starting'
        }
      },
      bounds: {
        flowerDrop: {
          label: 'Poor fruit set',
          value: [60, 85],
          unit: '°F',
          source: ['nevgPepper'],
          sourceDetail: 'Poor set under 60 °F at night or over 85 °F by day',
          checked: '2026-12-14',
          kind: 'sourced',
          opened: true
        },
        dayCeiling: {
          label: 'Day air ceiling',
          value: 80,
          unit: '°F',
          source: ['albertaPepper'],
          sourceDetail: 'Fruit set falls above 27 °C',
          checked: '2026-12-14',
          kind: 'sourced',
          opened: true
        }
      },
      humidity: {
        maxRh: {
          label: 'Never held over',
          value: 90,
          unit: '%',
          source: 'Starting value, no pepper page behind it (tomato guide limit)',
          checked: '2026-12-14',
          kind: 'starting'
        }
      },
      stages: {
        settle: {
          label: 'Settling in',
          value: { days: 7, temp: 69 },
          unit: '°F',
          source: ['albertaPepper'],
          sourceDetail: 'Constant 20 to 21 °C for the first week in the house',
          checked: '2026-12-14',
          kind: 'sourced',
          opened: true
        }
      },
      plant: {
        measure: null,
        paceField: 'newClusters',
        paceTolerance: {
          label: 'Pace tolerance around variety normal',
          value: 0.5,
          unit: 'clusters/week',
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        }
      },
      water: {
        depletionP: {
          label: 'Share of available water before it slows',
          value: { p: 0.30, refEtcMm: 5, slope: 0.04 },
          unit: 'share',
          source: ['fao56Tables'],
          sourceDetail: 'Table 22 at ETc about 5 mm a day',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        kc: {
          label: 'Crop coefficient (Kc) and stage days',
          value: { ini: 0.6, mid: 1.05, trellisedMid: 1.15, end: 0.9, stages: [25, 35, 40, 20] },
          unit: 'Kc / days',
          source: ['fao56Tables'],
          sourceDetail: 'Table 12 (footnote 2 for plants trained 1.5 to 2 m up) and Table 11',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        lastRunHours: {
          label: 'Last watering before sunset',
          value: { soil: 4, bag: 2 },
          unit: 'hours',
          source: ['water316'],
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        leanShiftHours: {
          label: 'Watering time shift per lean direction',
          value: 1,
          unit: 'hours',
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        },
        heat: {
          label: 'Extra water on hot days',
          value: [[85, 0.2], [95, 0.3]],
          unit: '°F / share',
          source: 'A greenhouse control vendor (trial figure, issue #316)',
          checked: '2026-12-15',
          kind: 'starting'
        },
        fullSizeDays: {
          label: 'Days to full canopy water use',
          value: 60,
          unit: 'days',
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        },
        rootDepth: {
          label: 'Full root depth under drip',
          value: 1.25,
          unit: 'ft',
          source: 'Starting value for drip beds, no source',
          sourceDetail: 'Shallower than FAO-56 Table 22 (1.6 to 3.3 ft): check by digging beside a drip line; grows from 0.5 ft at planting to full depth by end of development',
          checked: '2026-12-26',
          kind: 'starting'
        }
      },
      feed: {
        schedule: {
          label: 'Feed recipe schedule',
          value: [
            { from: 'planting', recipe: 'grow' },
            { from: 'firstFruitSet', recipe: 'fruit' }
          ],
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        },
        aim: {
          label: 'Feed at the dripper in bags',
          value: [
            { N: [70, 90], P: [47, 50], K: [120, 144], Ca: [144, 150], Mg: [40, 60], S: [50, 50] },
            { N: [100, 120], P: [47, 50], K: [150, 350], Ca: [150, 160], Mg: [40, 60], S: [50, 60] },
            { N: [150, 190], P: [47, 50], K: [200, 350], Ca: [150, 200], Mg: [50, 60], S: [60, 60] }
          ],
          unit: 'ppm',
          source: ['ufIfasHydroponic', 'ohioHydroponic'],
          sourceDetail: 'Lowest to highest of the two published recipes, as elements in the water at the plant; for bags, where the feed is the whole diet. A tomato recipe: no published table by stage was found for peppers',
          checked: '2026-12-28',
          kind: 'sourced',
          opened: true
        },
        aimDays: {
          label: 'Days from planting each feed starts',
          value: [0, 14, 35],
          unit: 'days',
          source: 'Starting value: the recipes go by cluster, taken as one a week with the first open at planting',
          checked: '2026-12-28',
          kind: 'starting'
        }
      },
      levers: {
        byMethod: {
          label: 'Steering levers by growing medium',
          value: {
            soil: ['climate', 'water-timing'],
            bag: ['climate', 'water', 'feed']
          },
          source: 'The planner’s farm model (#441)',
          checked: '2026-12-15',
          kind: 'owner'
        }
      },
      end: {}
    },

    cucumber: {
      name: 'Cucumber',
      climate: {
        night: {
          label: 'Night',
          value: { dull: 65, bright: 71 },
          unit: '°F',
          source: ['purdueCucumber', 'psuCucumber'],
          sourceDetail: 'Nights of 64 to 71 °F (Purdue), begun at 65 °F (Penn State: misshapen fruit under 65)',
          checked: '2026-12-14',
          kind: 'sourced',
          opened: true
        },
        dayVent: {
          label: 'Day, vent at',
          value: { dull: 77, bright: 84 },
          unit: '°F',
          source: ['purdueCucumber'],
          sourceDetail: 'Days of 77 to 84 °F',
          checked: '2026-12-14',
          kind: 'sourced',
          opened: true
        },
        leanStep: {
          label: 'Day step per lean',
          value: 0,
          unit: '°F',
          source: ['purdueCucumber'],
          sourceDetail: 'No DIF step given',
          checked: '2026-12-14',
          kind: 'sourced',
          opened: true
        },
        paceStep: {
          label: '24-hour average moves by',
          value: 1,
          unit: '°F',
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        },
        nightStep: {
          label: 'Warmer nights, a move',
          value: 3,
          unit: '°F',
          source: 'Starting value, no source',
          checked: '2026-12-23',
          kind: 'starting'
        },
        dayStep: {
          label: 'Warmer days, a move',
          value: 3,
          unit: '°F',
          source: 'Starting value, no source',
          checked: '2026-12-23',
          kind: 'starting'
        },
        dayStepDays: {
          label: 'Warmer days last',
          value: 3,
          unit: 'days',
          source: 'Starting value, no source',
          checked: '2026-12-23',
          kind: 'starting'
        }
      },
      bounds: {
        flowerDrop: {
          label: 'Misshapen fruit or poor set',
          value: [65, 90],
          unit: '°F',
          source: ['psuCucumber'],
          sourceDetail: 'Misshapen fruit under 65 °F; fruit set fails over about 90 °F',
          checked: '2026-12-14',
          kind: 'sourced',
          opened: true
        },
        dayCeiling: {
          label: 'Day air ceiling',
          value: 85,
          unit: '°F',
          source: ['uvmHeat'],
          sourceDetail: 'Above 85 °F growth slows and fruit set may fall',
          checked: '2026-12-14',
          kind: 'sourced',
          opened: true
        }
      },
      humidity: {
        maxRh: {
          label: 'Never held over',
          value: 90,
          unit: '%',
          source: 'Starting value, no cucumber page behind it (tomato guide limit)',
          checked: '2026-12-14',
          kind: 'starting'
        }
      },
      stages: {
        settle: {
          label: 'Settling in',
          value: { days: 7, temp: 75 },
          unit: '°F',
          source: ['missouriCucumber'],
          sourceDetail: '73 to 77 °F day and night for the first week after transplanting',
          checked: '2026-12-14',
          kind: 'sourced',
          opened: true
        }
      },
      plant: {
        measure: null,
        paceField: 'newClusters',
        matureLeaves: {
          label: 'Mature leaves target',
          value: 20,
          unit: 'leaves',
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        },
        paceTolerance: {
          label: 'Pace tolerance around variety normal',
          value: 0.5,
          unit: 'clusters/week',
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        }
      },
      water: {
        depletionP: {
          label: 'Share of available water before it slows',
          value: { p: 0.50, refEtcMm: 5, slope: 0.04 },
          unit: 'share',
          source: ['fao56Tables'],
          sourceDetail: 'Table 22 at ETc about 5 mm a day',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        kc: {
          label: 'Crop coefficient (Kc) and stage days',
          value: { ini: 0.6, mid: 1.0, trellisedMid: 1.15, end: 0.75, stages: [20, 30, 40, 15] },
          unit: 'Kc / days',
          source: ['fao56Tables'],
          sourceDetail: 'Table 12 (footnote 2 for plants trained 1.5 to 2 m up) and Table 11',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        lastRunHours: {
          label: 'Last watering before sunset',
          value: { soil: 4, bag: 2 },
          unit: 'hours',
          source: ['water316'],
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        leanShiftHours: {
          label: 'Watering time shift per lean direction',
          value: 1,
          unit: 'hours',
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        },
        heat: {
          label: 'Extra water on hot days',
          value: [[85, 0.2], [95, 0.3]],
          unit: '°F / share',
          source: 'A greenhouse control vendor (trial figure, issue #316)',
          checked: '2026-12-15',
          kind: 'starting'
        },
        fullSizeDays: {
          label: 'Days to full canopy water use',
          value: 35,
          unit: 'days',
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        },
        rootDepth: {
          label: 'Full root depth under drip',
          value: 1.5,
          unit: 'ft',
          source: 'Starting value for drip beds, no source',
          sourceDetail: 'Shallower than FAO-56 Table 22 (2.3 to 3.9 ft): check by digging beside a drip line; grows from 0.5 ft at planting to full depth by end of development',
          checked: '2026-12-26',
          kind: 'starting'
        }
      },
      feed: {
        schedule: {
          label: 'Feed recipe schedule',
          value: [
            { from: 'planting', recipe: 'grow' }
          ],
          source: 'Starting value, no source',
          checked: '2026-12-15',
          kind: 'starting'
        },
        aim: {
          label: 'Feed at the dripper in bags',
          value: [
            { N: null, P: [47, 50], K: [120, 144], Ca: [144, 150], Mg: [40, 60], S: [50, 50] },
            { N: null, P: [47, 50], K: [150, 350], Ca: [150, 160], Mg: [40, 60], S: [50, 60] },
            { N: [150, 190], P: [47, 50], K: [200, 350], Ca: [150, 200], Mg: [50, 60], S: [60, 60] }
          ],
          unit: 'ppm',
          source: ['ufIfasHydroponic', 'ohioHydroponic'],
          sourceDetail: 'Lowest to highest of the two published recipes, as elements in the water at the plant; for bags, where the feed is the whole diet. A tomato recipe: none by stage was found for cucumbers, which need more nitrogen early by a figure the source does not give',
          checked: '2026-12-28',
          kind: 'sourced',
          opened: true
        },
        aimDays: {
          label: 'Days from planting each feed starts',
          value: [0, 14, 35],
          unit: 'days',
          source: 'Starting value: the recipes go by cluster, taken as one a week with the first open at planting',
          checked: '2026-12-28',
          kind: 'starting'
        }
      },
      levers: {
        byMethod: {
          label: 'Steering levers by growing medium',
          value: {
            soil: ['climate', 'water-timing'],
            bag: ['climate', 'water', 'feed']
          },
          source: 'The planner’s farm model (#441)',
          checked: '2026-12-15',
          kind: 'owner'
        }
      },
      end: {}
    }
  };

  /* Crops with water-use coefficients only (not steered by climate or walk heads). */
  const kcOnly = {
    lettuce: {
      name: 'Lettuce',
      water: {
        depletionP: {
          label: 'Share of available water before it slows',
          value: { p: 0.30, refEtcMm: 5, slope: 0.04 },
          unit: 'share',
          source: ['fao56Tables'],
          sourceDetail: 'Table 22 at ETc about 5 mm a day',
          checked: '2026-12-20',
          kind: 'sourced',
          opened: false
        },
        kc: {
          label: 'Crop coefficient (Kc) and stage days',
          value: { ini: 0.7, mid: 1.0, end: 0.95, stages: [20, 30, 15, 10] },
          unit: 'Kc / days',
          source: ['fao56Tables'],
          sourceDetail: 'Table 12 and Table 11',
          checked: '2026-12-15',
          kind: 'sourced',
          opened: false
        },
        rootDepth: {
          label: 'Full root depth under drip',
          value: 0.75,
          unit: 'ft',
          source: 'Starting value for drip beds, no source',
          sourceDetail: 'Shallower than FAO-56 Table 22 (1.0 to 1.6 ft): check by digging beside a drip line; grows from 0.5 ft at planting to full depth by end of development',
          checked: '2026-12-26',
          kind: 'starting'
        }
      }
    },
    pea: {
      name: 'Snap pea',
      water: {
        depletionP: {
          label: 'Share of available water before it slows',
          value: { p: 0.35, refEtcMm: 5, slope: 0.04 },
          unit: 'share',
          source: ['fao56Tables'],
          sourceDetail: 'Table 22 at ETc about 5 mm a day',
          checked: '2026-12-20',
          kind: 'sourced',
          opened: false
        },
        kc: {
          label: 'Crop coefficient (Kc) and stage days',
          value: { ini: 0.5, mid: 1.15, end: 1.1, stages: [15, 25, 35, 15] },
          unit: 'Kc / days',
          source: ['fao56Tables'],
          sourceDetail: 'Table 12 and Table 11',
          checked: '2026-12-20',
          kind: 'sourced',
          opened: false
        },
        rootDepth: {
          label: 'Full root depth under drip',
          value: 1.5,
          unit: 'ft',
          source: 'Starting value for drip beds, no source',
          sourceDetail: 'Shallower than FAO-56 Table 22 (2.0 to 3.3 ft): check by digging beside a drip line; grows from 0.5 ft at planting to full depth by end of development',
          checked: '2026-12-26',
          kind: 'starting'
        }
      }
    },
    bean: {
      name: 'Bush bean',
      water: {
        depletionP: {
          label: 'Share of available water before it slows',
          value: { p: 0.45, refEtcMm: 5, slope: 0.04 },
          unit: 'share',
          source: ['fao56Tables'],
          sourceDetail: 'Table 22 at ETc about 5 mm a day',
          checked: '2026-12-20',
          kind: 'sourced',
          opened: false
        },
        kc: {
          label: 'Crop coefficient (Kc) and stage days',
          value: { ini: 0.5, mid: 1.05, end: 0.9, stages: [20, 30, 30, 10] },
          unit: 'Kc / days',
          source: ['fao56Tables'],
          sourceDetail: 'Table 12 and Table 11',
          checked: '2026-12-20',
          kind: 'sourced',
          opened: false
        },
        rootDepth: {
          label: 'Full root depth under drip',
          value: 1.25,
          unit: 'ft',
          source: 'Starting value for drip beds, no source',
          sourceDetail: 'Shallower than FAO-56 Table 22 (1.6 to 2.3 ft): check by digging beside a drip line; grows from 0.5 ft at planting to full depth by end of development',
          checked: '2026-12-26',
          kind: 'starting'
        }
      }
    }
  };

  /* Plant problems seen on the weekly walk, and what each points to in the levers' terms. */
  const problems = {
    edema: {
      problemKind: 'disorder',
      label: 'Blisters under the leaves',
      also: 'edema',
      picture: 'edema',
      signals: { soil: 'drier', air: 'drier' },
      source: ['uconnUmdEdema'],
      checked: '2026-12-15',
      kind: 'sourced',
      opened: false
    },
    aerialRoots: {
      problemKind: 'disorder',
      label: 'Roots growing on the stems',
      picture: 'aerial-roots',
      signals: { soil: 'no-later', air: 'drier', task: 'Check roots, drainage and watering; if the plant wilts too, cut its stem and look for brown inside.' },
      source: ['usuInraeRoots'],
      checked: '2026-12-26',
      kind: 'sourced',
      opened: false
    },
    bullish: {
      problemKind: 'disorder',
      label: 'Thick, dark, curled tops, few flowers',
      also: 'bullish',
      picture: 'bullish',
      crops: ['tomato'],
      balance: 'leafy',
      signals: { task: 'Hold back on nitrogen at the next mix.' },
      source: ['msuBullish'],
      checked: '2026-12-15',
      kind: 'sourced',
      opened: false
    },
    leafRoll: {
      problemKind: 'disorder',
      label: 'Leaves rolling up',
      picture: 'leaf-roll',
      signals: { task: 'Check heat and watering; often harmless.' },
      source: ['umassUgaLeafRoll'],
      checked: '2026-12-15',
      kind: 'sourced',
      opened: false
    },
    blossomEndRot: {
      problemKind: 'disorder',
      label: 'Dark, sunken fruit bottoms',
      also: 'blossom-end rot',
      picture: 'ber',
      signals: { soil: 'steadier', task: 'Keep watering even; check the salt level at the next test.' },
      source: ['umdBer'],
      checked: '2026-12-15',
      kind: 'sourced',
      opened: false
    },
    cracking: {
      problemKind: 'disorder',
      label: 'Split fruit',
      picture: 'cracking',
      signals: { soil: 'steadier' },
      source: ['ufIfasCracking'],
      checked: '2026-12-15',
      kind: 'sourced',
      opened: false
    },
    catface: {
      problemKind: 'disorder',
      label: 'Scarred, misshapen fruit bottoms',
      also: 'catfacing',
      picture: 'catface',
      signals: { task: 'Check night lows while flowering; raise the night floor a degree if they dip.' },
      source: ['msuUfCatface'],
      checked: '2026-12-15',
      kind: 'sourced',
      opened: false
    },
    blotchy: {
      problemKind: 'disorder',
      label: 'Patchy ripening',
      also: 'blotchy ripening',
      picture: 'blotchy',
      signals: { task: 'Ask the next leaf test for potassium.', lab: true },
      source: ['umassNcsuBlotchy'],
      checked: '2026-12-15',
      kind: 'sourced',
      opened: false
    },
    grayMold: {
      problemKind: 'disease',
      label: 'Grey fuzzy mould',
      also: 'botrytis',
      picture: 'gray-mold',
      signals: { air: 'drier', soil: 'no-later', task: 'Remove affected leaves; scout again in 3 days.' },
      source: ['issue349'],
      checked: '2026-12-15',
      kind: 'sourced',
      opened: false
    },
    leafMold: {
      problemKind: 'disease',
      leafDisease: true,
      label: 'Yellow spots on top, olive fuzz below',
      also: 'leaf mould',
      picture: 'leaf-mold',
      crops: ['tomato'],
      signals: { air: 'drier', soil: 'no-later', task: 'Scout the whole house; note varieties hit.' },
      source: ['issue349'],
      checked: '2026-12-15',
      kind: 'sourced',
      opened: false
    },
    powderyMildew: {
      problemKind: 'disease',
      leafDisease: true,
      label: 'White powder on leaves',
      also: 'powdery mildew',
      picture: 'powdery',
      signals: { task: 'Act at the first spots: sprays prevent it but don’t cure it. Scout weekly.' },
      source: ['umassPowderyMildew'],
      checked: '2026-12-26',
      kind: 'sourced',
      opened: false
    },
    downyMildew: {
      problemKind: 'disease',
      leafDisease: true,
      label: 'Angular yellow patches, grey underneath',
      also: 'downy mildew',
      picture: 'downy',
      crops: ['cucumber'],
      signals: { air: 'drier', soil: 'no-later', task: 'Act today: it spreads in days.' },
      source: ['issue349'],
      checked: '2026-12-15',
      kind: 'sourced',
      opened: false
    },
    pests: {
      problemKind: 'pest',
      label: 'Insects or mites',
      picture: 'pests',
      signals: { task: 'Note which, and where; check traps.' },
      source: 'Starting value, no source',
      checked: '2026-12-15',
      kind: 'starting'
    },
    other: {
      problemKind: 'other',
      label: 'Something else',
      picture: 'camera',
      signals: { task: 'Add a photo; it goes to the season record.' },
      source: 'The planner’s farm model (#441)',
      checked: '2026-12-15',
      kind: 'owner'
    },
    thrips: {
      problemKind: 'pest',
      label: 'Thrips',
      signals: { task: 'Check the flowers and the sticky cards; look for spotted wilt nearby.' },
      source: ['umdThrips', 'uconnUmassScouting'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    aphids: {
      problemKind: 'pest',
      label: 'Aphids',
      signals: { task: 'Look under leaves and at the tips on the plants either side.' },
      source: ['uconnUmassScouting'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    mites: {
      problemKind: 'pest',
      label: 'Spider mites',
      signals: { task: 'Look under leaves with a hand lens on the plants either side.' },
      source: ['uconnUmassScouting'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    whitefly: {
      problemKind: 'pest',
      label: 'Whitefly',
      signals: { task: 'Check the top leaves on the plants either side.' },
      source: ['umassIpmScouting'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    russetMites: {
      problemKind: 'pest',
      label: 'Russet mites',
      crops: ['tomato'],
      signals: { task: 'Check the green leaves just above the bronzed ones with a 14x lens.' },
      source: ['ucIpmRussetMite', 'umassRussetMite'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    broadMites: {
      problemKind: 'pest',
      label: 'Broad mites',
      crops: ['pepper'],
      signals: { task: 'Check the newest leaves with a 20x lens.' },
      source: ['uconnBroadMites'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    leafminers: {
      problemKind: 'pest',
      label: 'Leaf miners',
      crops: ['tomato'],
      signals: { task: 'Note how far up the plant the trails go.' },
      source: ['ucIpmLeafminers'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    caterpillars: {
      problemKind: 'pest',
      label: 'Caterpillars',
      signals: { task: 'Look for droppings; pick them off, but leave any carrying wasp cocoons.' },
      source: ['umassHornworm'],
      checked: '2026-12-26',
      kind: 'sourced',
      opened: false
    },
    fungusGnats: {
      problemKind: 'pest',
      label: 'Fungus gnats',
      crops: ['cucumber', 'pepper'],
      signals: { task: 'Check the root zone for larvae with a slice of potato.' },
      source: ['umassIpmScouting'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    septoria: {
      problemKind: 'disease',
      leafDisease: true,
      label: 'Septoria leaf spot',
      crops: ['tomato'],
      signals: { task: 'Take off the spotted lower leaves and bag them.' },
      source: ['ncsuSeptoria', 'umnTomatoLeafSpot'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    earlyBlight: {
      problemKind: 'disease',
      leafDisease: true,
      label: 'Early blight',
      crops: ['tomato'],
      signals: { task: 'Take off the spotted lower leaves and bag them.' },
      source: ['umassTomatoBlights'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    lateBlight: {
      problemKind: 'disease',
      label: 'Late blight',
      crops: ['tomato'],
      signals: { task: 'Photograph it and send a sample to a lab today.' },
      source: ['umassTomatoBlights'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    bacterial: {
      problemKind: 'disease',
      label: 'Bacterial spot or speck',
      crops: ['tomato'],
      signals: { task: 'Look at a green fruit nearby; keep hands and tools off wet leaves.' },
      source: ['msuBacterialSpeckSpot'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    bactSpeck: {
      problemKind: 'disease',
      label: 'Bacterial speck',
      crops: ['tomato'],
      signals: { task: 'Keep hands and tools off wet leaves.' },
      source: ['msuBacterialSpeckSpot'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    bactSpot: {
      problemKind: 'disease',
      label: 'Bacterial spot',
      crops: ['tomato', 'pepper'],
      signals: { task: 'Keep hands and tools off wet leaves.' },
      source: ['umnBacterialSpot'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    tswv: {
      problemKind: 'disease',
      label: 'Spotted wilt',
      crops: ['tomato', 'pepper'],
      signals: { task: 'Pull the plant and bag it; look for thrips.' },
      source: ['unhTswv', 'umdTswv'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    ghostSpot: {
      problemKind: 'disease',
      label: 'Ghost spots',
      crops: ['tomato'],
      signals: { air: 'drier', task: 'Look for gray mold cankers nearby.' },
      source: ['uconnTomatoFoliar', 'umassGhostSpot'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    grayMoldFruit: {
      problemKind: 'disease',
      label: 'Gray mold on fruit',
      signals: { air: 'drier', soil: 'no-later', task: 'Take off the affected fruit and old flowers.' },
      source: ['ctCaesGrayMold'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    bacterialCanker: {
      problemKind: 'disease',
      label: 'Bacterial canker?',
      crops: ['tomato'],
      signals: { task: 'Cut a stem low down and look; send a sample to a lab.' },
      source: ['ufIfasBacterialCanker'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    pith: {
      problemKind: 'disease',
      label: 'Hollow or dark pith',
      crops: ['tomato'],
      signals: { task: 'Cut a stem lengthwise and look.' },
      source: ['umnPithNecrosis', 'umassPithNecrosis'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    rootRot: {
      problemKind: 'disease',
      label: 'Brown roots',
      signals: { task: 'Look at the roots before any change to the water.' },
      source: ['msuGreenhouseTomatoDiseases'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    angularLeafSpot: {
      problemKind: 'disease',
      label: 'Angular leaf spot',
      crops: ['cucumber'],
      signals: { task: 'Look underneath early in the day: fuzz would be downy mildew.' },
      source: ['umnAngularLeafSpot'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    gummyStem: {
      problemKind: 'disease',
      label: 'Gummy stem blight',
      crops: ['cucumber'],
      signals: { task: 'Check the stem base for amber drops.' },
      source: ['albertaCucumberReading'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    wilt: {
      problemKind: 'disorder',
      label: 'Wilting plants',
      signals: { task: 'Check the stem base and the roots before you water.' },
      source: ['msuGreenhouseTomatoDiseases'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    unknown: {
      problemKind: 'other',
      label: 'Not named yet',
      signals: {},
      source: 'The planner’s plant reading (#1079)',
      checked: '2026-12-22',
      kind: 'owner'
    },
    nDef: {
      problemKind: 'disorder',
      label: 'Looks like low nitrogen',
      element: 'N',
      signals: { task: 'Check the injector, the dial and the stock tank first. Then a tissue sample.' },
      source: ['umassKeyNutrients'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    pDef: {
      problemKind: 'disorder',
      label: 'Looks like low phosphorus',
      element: 'P',
      signals: { task: 'Check how cold the roots are. Take a tissue sample.' },
      source: ['umassKeyNutrients'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    kDef: {
      problemKind: 'disorder',
      label: 'Looks like low potassium',
      element: 'K',
      signals: { task: 'Take a tissue sample.' },
      source: ['umassKeyNutrients', 'nswCucumberNutrition'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    yellowLower: {
      problemKind: 'disorder',
      label: 'Looks like low magnesium',
      element: 'Mg',
      signals: { task: 'Take a tissue sample.' },
      source: ['umassKeyNutrients'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    feDef: {
      problemKind: 'disorder',
      label: 'Looks like low iron',
      element: 'Fe',
      signals: { task: 'Check the pH first. Then a tissue sample.' },
      source: ['umassOutlineNutrients'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    mnDef: {
      problemKind: 'disorder',
      label: 'Looks like low manganese',
      crops: ['tomato'],
      element: 'Mn',
      signals: { task: 'Check the pH first. Then a tissue sample.' },
      source: ['umassOutlineNutrients'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    bDef: {
      problemKind: 'disorder',
      label: 'Looks like low boron',
      crops: ['tomato'],
      element: 'B',
      signals: { task: 'Take a tissue sample: calcium looks nearly the same.' },
      source: ['umassOutlineNutrients'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    caDef: {
      problemKind: 'disorder',
      label: 'Looks like low calcium',
      element: 'Ca',
      signals: { task: 'Keep watering even. Take a tissue sample.' },
      source: ['umassOutlineNutrients', 'greenhouseCanadaCucumberCa'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    sDef: {
      problemKind: 'disorder',
      label: 'Looks like low sulfur',
      element: 'S',
      signals: { task: 'Take a tissue sample.' },
      source: ['umassKeyNutrients'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    paleTop: {
      problemKind: 'disorder',
      label: 'Pale new leaves',
      crops: ['pepper'],
      signals: { task: 'Take a tissue sample.' },
      source: ['umassOutlineNutrients'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    sunscald: {
      problemKind: 'disorder',
      label: 'Sunscald',
      crops: ['tomato', 'pepper'],
      signals: { task: 'Keep leaves over the fruit.' },
      source: ['msuTomatoTroubles'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    zipper: {
      problemKind: 'disorder',
      label: 'Zipper scars',
      crops: ['tomato'],
      signals: { task: 'Note the variety.' },
      source: ['ucTomatoProblems'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    puffy: {
      problemKind: 'disorder',
      label: 'Puffy fruit',
      crops: ['tomato'],
      signals: { task: 'Check the temperatures while those fruit set.' },
      source: ['umdTomatoFruitDisorders', 'ncsuPeetTomatoDisorders'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    blossomDrop: {
      problemKind: 'disorder',
      label: 'Flowers dropping',
      signals: { task: 'Check day and night temperatures. Keep every fruit that sets.' },
      source: ['iastateTomatoDisorders', 'ucTomatoProblems'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    },
    crooked: {
      problemKind: 'disorder',
      label: 'Crooked or pinched cucumbers',
      crops: ['cucumber'],
      signals: { task: "Check the last week's heat and watering." },
      source: ['udelCucumberDisorders'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: true
    },
    fruitYellow: {
      problemKind: 'disorder',
      label: 'Young cucumbers yellowing',
      crops: ['cucumber'],
      signals: { task: 'Check heat, watering and how many fruit each plant carries.' },
      source: ['udelCucumberDisorders', 'umnVegUpdate2023'],
      checked: '2026-12-22',
      kind: 'sourced',
      opened: false
    }
  };

  /* Weekly hand jobs suggested from the walk, steer, problems and day out. */
  const work = {
    thinClusters: {
      label: 'Thin new fruit clusters',
      picture: 'cluster',
      how: 'When fruit are dime sized, keep 5 to 7 on slicers and 4 on very large kinds. Leave cherry, grape and plum clusters whole.',
      why: 'Lighter fruit load lets the plant grow more leaf.',
      steer: 'leaf',
      crops: ['tomato'],
      source: ['johnnysPruning'],
      checked: '2026-12-26',
      kind: 'sourced',
      opened: false
    },
    lowerLeaves: {
      label: 'Strip the lower leaves',
      picture: 'leaves',
      how: 'Take leaves off below the lowest ripening cluster.',
      why: 'More air through the bottom of the plant; fewer leaves to feed.',
      crops: ['tomato', 'cucumber', 'pepper'],
      source: 'Starting value, no source',
      checked: '2026-12-15',
      kind: 'starting'
    },
    suckers: {
      label: 'Take off side shoots',
      picture: 'sucker',
      how: 'Snap off shoots in the leaf joints while small.',
      why: 'Keeps the plant to one head.',
      crops: ['tomato'],
      source: 'Starting value, no source',
      checked: '2026-12-15',
      kind: 'starting'
    },
    removeAffected: {
      label: 'Remove affected leaves',
      picture: 'bag',
      how: 'Bag them and take them out of the house.',
      why: 'Fewer spores left in the house.',
      crops: ['tomato', 'cucumber', 'pepper'],
      source: ['issue349'],
      checked: '2026-12-15',
      kind: 'sourced',
      opened: false
    },
    topPlants: {
      label: 'Top the plants',
      picture: 'top',
      how: 'Pinch out each head above the last cluster, and the flowers that have not set.',
      why: 'The crop comes out soon: what is on the plant ripens instead of new growth that would not.',
      end: true,
      crops: ['tomato'],
      source: ['tomatoTop'],
      checked: '2026-12-15',
      kind: 'sourced',
      opened: false
    }
  };

  const data = { KINDS, SOURCES, crops, kcOnly, problems, work };
  if (typeof module === 'object' && module.exports) {
    module.exports = data;
  } else {
    root.LRFCropGuide = data;
  }
})(typeof window === 'object' ? window : globalThis);
