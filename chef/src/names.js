// Seed catalogs name a variety for a grower: the crop again, the treatment, a trade code. A chef reads the name alone.
// Only the wording on the page changes. Every id, the photo lookup and what is sent to the farm keep the farm's own label.
const KNOWN = {
  'nabai spring pak choi':'Nabai',
  'chameleon kale':'Chameleon',
  'renee prospera active dmr':'Renee Prospera',
  'doron prospera active dmr':'Doron Prospera',
  'ouachita thornless blackberry':'Ouachita',
  'prime-ark freedom primocane blackberry':'Prime-Ark Freedom',
  'sweet-ark ponca blackberry':'Sweet-Ark Ponca',
  'aji dulce 1 pepper seeds':'Aji Dulce',
  'expertise salanova – hydroponic green sweet crisp':'Salanova Green Sweet Crisp',
  'expertise salanova – hydroponic green sw':'Salanova Green Sweet Crisp',
  'bean dawson seed':'Dawson',
  'katrina mini cucumber seed':'Katrina',
  'cucumber snack seed':'Snack',
  'deltastar mini cucumber':'Deltastar',
  'cucumber sweet success seed':'Sweet Success',
  'orange sparky xsl':'Orange Sparky',
  'mini napa #2':'Mini Napa',
  'beet anello seed':'Anello',
  'delistem sbs-04601':'Delistem',
  'ishtar snacking beit alpha':'Ishtar',
  'south wind slicing cucumber':'South Wind',
  'common wealth pickling cucumber':'Common Wealth',
  'wonderland radish':'Wonderland',
  'aji dulce long pepper':'Aji Dulce Long',
  'aji mango round pepper':'Aji Mango Round',
  'habanada habanero pepper seeds':'Habanada',
  'habanero sweet yellow pepper seeds':'Habanero Sweet Yellow',
  'habanero trick or treat numex - no heat - pepper seeds':'NuMex Trick or Treat',
  'pea, dwarf grey sugar':'Dwarf Grey Sugar',
  'pea, field':'Field pea'
}
// The seed library lists some crops by how they are sown or sold. A chef reads the food.
const CROPS = {
  'asian eggplant':'Asian eggplant', 'mini cucumber':'Mini cucumbers', 'pickling cucumber':'Pickling cucumbers', 'pole bean':'Pole beans',
  'hakurei turnip':'Hakurei turnips', 'leek':'Leeks', 'scallion':'Scallions', 'tomatillo':'Tomatillos', 'strawberry (day-neutral)':'Strawberries',
  'salad mix (baby)':'Baby salad mix', 'rainbow carrots (bunched)':'Rainbow carrots'
}
export function cropName(label) {
  const plain = String(label ?? '').replace(/^micro\s*[-·–]\s*/i,'').replace(/\s+/g,' ').trim()
  return CROPS[plain.toLowerCase()] || plain || String(label ?? '')
}
export function chefName(label) {
  const plain = String(label ?? '').replace(/[®™]/g,'').replace(/\s+F1\b/g,'').split(' | ')[0].trim()
  const known = KNOWN[plain.toLowerCase()]
  if (known) return known
  // Salanova is the kind of head. The breeder's word before it means nothing to a kitchen.
  const head = /^\S+ salanova\s*[–-]?\s*(?:hydroponic\s+)?(\S.*)$/i.exec(plain)
  if (head) return 'Salanova '+head[1]
  // Any other label loses only the word for what is in the packet.
  return plain.replace(/\s+(?:pepper\s+)?seeds?$/i,'').trim() || plain || String(label ?? '')
}
// Two varieties of one crop never end up with the same name.
export function chefNames(labels) {
  const short = labels.map(chefName)
  return short.map((name,i) => short.some((other,j) => j!==i && other.toLowerCase()===name.toLowerCase()) ? labels[i] : name)
}
export function nameVarieties(varieties) {
  const names = chefNames((varieties || []).map(v => v.name))
  return (varieties || []).map((v,i) => names[i]===v.name ? v : {...v,name:names[i]})
}
// The order page and its receipts say the same names as the calendar. A receipt weighs its label against every other
// variety of that crop, offered or ordered, so two that shorten alike both keep the farm's label.
// The service names the crop on a receipt line and leaves its key out, so the crop's name joins the two.
export function forChef(data) {
  const orders = Array.isArray(data.orders) ? data.orders : []
  const labels = new Map()
  const add = (crop,label) => {
    if (!label) return
    if (!labels.has(crop)) labels.set(crop,new Set())
    labels.get(crop).add(label)
  }
  for (const w of data.weeks) for (const item of w.items) for (const v of item.varieties || []) add(item.name,v.name)
  for (const o of orders) for (const l of o.lines) add(l.name,l.variety)
  const short = new Map([...labels].map(([crop,set]) => {
    const all = [...set], names = chefNames(all)
    return [crop,new Map(all.map((label,i) => [label,names[i]]))]
  }))
  const say = (crop,label) => short.get(crop)?.get(label) ?? label
  return {...data,
    weeks:data.weeks.map(w=>({...w,items:w.items.map(item=>({...item,varieties:(item.varieties || []).map(v=>({...v,name:say(item.name,v.name)}))}))})),
    ...(Array.isArray(data.orders) ? {orders:orders.map(o=>({...o,lines:o.lines.map(l=>l.variety ? {...l,variety:say(l.name,l.variety)} : l)}))} : {})}
}
