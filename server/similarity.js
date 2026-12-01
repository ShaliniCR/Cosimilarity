export function cosineSimilarity(a, b) {
  if (a.length !== b.length) throw new Error('Vector dimensions differ');
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/** All unique pairs (i<j), sorted by similarity descending. */
export function allPairs(items) {
  const pairs = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      pairs.push({
        a: { id: items[i].id, text: items[i].text },
        b: { id: items[j].id, text: items[j].text },
        score: cosineSimilarity(items[i].vector, items[j].vector),
      });
    }
  }
  return pairs.sort((x, y) => y.score - x.score);
}
