/**
 * Resolve a clean food category key for fallback illustrated thumbnails
 * without triggering external image requests.
 */
export function resolveFoodCategoryKind(food) {
  if (!food) return 'neutral';
  const source = String(food.source || '').toLowerCase();
  const cat = String(food.category || '').toLowerCase();
  const name = String(food.name || '').toLowerCase();

  if (source === 'manual' || cat.includes('manual')) return 'neutral';
  if (source === 'openfoodfacts' || source === 'barcode' || cat.includes('packaged')) return 'packaged';

  if (/(rice|kanji|biriyani|pulao|khichdi|congee|chawal)/i.test(cat) || /\b(rice|kanji|biriyani|pulao|chawal)\b/i.test(name)) {
    return 'rice';
  }
  if (/(breakfast|bread|dosa|idli|rot|parotta|appam|puttu)/i.test(cat) || /\b(appam|puttu|parotta|pathiri|orotti|dosa|idli|idiyappam|chapati|poori|paratha|upma|bread|kallappam)\b/i.test(name)) {
    return 'bread';
  }
  if (/(beverage|drink|juice|shake|tea|coffee)/i.test(cat) || /\b(tea|chai|coffee|juice|shake|lassi|buttermilk|milk|kaapi)\b/i.test(name)) {
    return 'drink';
  }
  if (/(fruit|sweet|payasam|dessert|snack)/i.test(cat) && /\b(banana|nendran|fruit|mango|jackfruit|apple|berry|pazham|payasam|pradhaman|ada)\b/i.test(name)) {
    return 'fruit';
  }
  if (/(curry|thoran|avial|sadya|non-veg|fish|meat|egg|dal|sambar|side|kappa)/i.test(cat) || /\b(curry|thoran|avial|sambar|roast|fry|stew|masala|kalan|erisseri|olan|pachadi|theeyal|egg|chicken|fish|beef|mutton|prawns|kadala)\b/i.test(name)) {
    return 'curry';
  }
  return 'neutral';
}
