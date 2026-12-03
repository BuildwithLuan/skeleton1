// Small synthetic menu. Matching uses pantry words and cuisine preference only.
export const MENU = Object.freeze([
  { name: "Bean and rice bowl", cuisine: "mexican", ingredients: ["rice", "beans", "onion"] },
  { name: "Tomato pasta", cuisine: "italian", ingredients: ["pasta", "tomato", "garlic"] },
  { name: "Vegetable curry", cuisine: "indian", ingredients: ["potato", "onion", "spices"] },
  { name: "Egg fried rice", cuisine: "japanese", ingredients: ["rice", "egg", "onion"] },
  { name: "Pantry plate", cuisine: "any", ingredients: [] },
]);

const words = (t) => String(t).toLowerCase().split(/[^a-z]+/).filter(Boolean);

/** Highest pantry overlap among dishes matching the preference; first wins ties. */
export function pickDish(pantryText, preference = "any") {
  const have = new Set(words(pantryText));
  const pool = MENU.filter((d) => preference === "any" || d.cuisine === preference || d.cuisine === "any");
  let best = pool[pool.length - 1];
  let bestScore = -1;
  for (const d of pool) {
    const score = d.ingredients.filter((i) => have.has(i)).length;
    if (score > bestScore) { best = d; bestScore = score; }
  }
  return { name: best.name, cuisine: best.cuisine, uses: best.ingredients.filter((i) => have.has(i)) };
}
