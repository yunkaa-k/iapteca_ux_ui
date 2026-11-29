import { catalogSearchPattern } from './catalog';

export interface SearchProduct {
  _id: string;
  name: string;
  price: number;
  stock: number;
  image?: string;
  activeIngredient?: string;
  description?: string;
  category?: string;
  manufacturer?: string;
  dosage?: string;
  packSize?: number;
  requiresPrescription?: boolean;
  dosageForm?: string;
}

export function mobileSuggestedQueries(query: string, products: SearchProduct[], ingredients: string[]) {
  const ingredient = ingredients.find(value => !/[,;+]/.test(value));
  if (!ingredient) return suggestedQueries(query, products, ingredients).map(label => ({ label, query: label }));
  const base = ingredient.toLocaleLowerCase('uk-UA');
  if (base !== 'ібупрофен') return suggestedQueries(query, products, ingredients).map(label => ({ label, query: label }));
  const instrumental: Record<string, string> = { 'ібупрофен': 'ібупрофеном', 'парацетамол': 'парацетамолом' };
  return [
    { label: base, query: base },
    ...(products.some(product => product.dosageForm === 'tablets') ? [{ label: `${base} таблетки`, query: base, form: 'tablets' }] : []),
    { label: instrumental[base] ? `препарати з ${instrumental[base]}` : `препарати: ${base}`, query: base },
  ];
}

export function suggestedQueries(query: string, products: SearchProduct[], ingredients: string[]) {
  const ingredient = ingredients.find(value => !/[,;+]/.test(value));
  const product = products.find(value => ingredient && value.activeIngredient === ingredient) || products[0];
  const base = (ingredient || product?.name.replace(/\s+(?:\d|№).*$/u, '').trim() || query).toLocaleLowerCase('uk-UA');
  const candidates = [base, ...(product?.dosage ? [`${base} ${product.dosage}`] : []), ...(product?.packSize ? [`${base} №${product.packSize}`] : []), ...products.map(item => item.name.toLocaleLowerCase('uk-UA'))];
  return [...new Set(candidates)].filter(term => {
    const pattern = new RegExp(catalogSearchPattern(term), 'i');
    return products.some(item => pattern.test(item.name) || pattern.test(item.activeIngredient || ''));
  }).slice(0, 3);
}

export interface SearchSuggestions {
  products: SearchProduct[];
  ingredients: string[];
  correction: string | null;
}

export const popularQueries = ['ібупрофен', 'парацетамол', 'амокислав', 'дексаметазон', 'бісептол'];
export const symptomCategories = [
  { title: 'Біль', detail: 'Голова, зуби, м’язи', category: 'Біль і запалення', icon: 'pain' },
  { title: 'Застуда та грип', detail: 'Температура, кашель', category: 'Застуда та грип', icon: 'cold' },
  { title: 'Травлення', detail: 'Шлунок, кишечник', category: 'Шлунково-кишковий тракт', icon: 'digestive' },
  { title: 'Серце і тиск', detail: 'Серцево-судинні', category: 'Серцево-судинні', icon: 'heart' },
];

const normalized = (text: string) => text.normalize('NFKC').toLocaleLowerCase('uk-UA').trim();

// Optimal-string-alignment distance also counts a swapped adjacent pair as one typo.
export function spellingDistance(a: string, b: string) {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

export function findSpellingCorrection(query: string, source: string[]): string | null {
  const word = normalized(query);
  if (!/^[\p{L}]{3,32}$/u.test(word)) return null;
  const candidates = new Set(source.flatMap((value) => normalized(value).match(/[\p{L}]{3,32}/gu) || []));
  if (candidates.has(word)) return null;
  const threshold = word.length >= 7 ? 2 : 1;
  let best: string | null = null;
  let distance = threshold + 1;
  let ambiguous = false;
  for (const candidate of candidates) {
    if (Math.abs(candidate.length - word.length) > threshold) continue;
    const next = spellingDistance(word, candidate);
    if (next < distance) { best = candidate; distance = next; ambiguous = false; }
    else if (next === distance && candidate !== best) ambiguous = true;
  }
  return best && distance <= threshold && !ambiguous ? best : null;
}
