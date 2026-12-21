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
  'mini napa #2':'Mini Napa'
}
export function chefName(label) {
  const plain = String(label ?? '').split(' | ')[0].trim()
  const known = KNOWN[plain.toLowerCase()]
  if (known) return known
  // Any other label loses only the word for what is in the packet.
  return plain.replace(/\s+seeds?$/i,'').trim() || String(label ?? '')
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
// The order page and its receipts say the same names as the calendar.
export function forChef(data) {
  return {...data,
    weeks:data.weeks.map(w=>({...w,items:w.items.map(row=>({...row,varieties:nameVarieties(row.varieties)}))})),
    ...(Array.isArray(data.orders) ? {orders:data.orders.map(o=>({...o,lines:o.lines.map(l=>l.variety ? {...l,variety:chefName(l.variety)} : l)}))} : {})}
}
