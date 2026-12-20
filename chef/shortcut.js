// Kitchen names are only return addresses. The original invitation is
// still required on every new browser and is checked by sync on every use.
export const SHORT = /^(\/f\/[a-z0-9][a-z0-9-]{1,31})?\/([a-z0-9][a-z0-9-]{0,39})\/?$/;
export function kitchenPath(name) {
  const words = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) || [];
  const word = words.find(w => w.length >= 3 && !['the', 'sample', 'photos', 'api', 'originals'].includes(w));
  return '/' + (word || 'kitchen').slice(0, 40);
}
export async function linkId(key) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
}
