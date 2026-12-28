// Recherche tolérante : sans accents, sans majuscules, tous les mots doivent apparaître.
// « equation newton » trouve « TP 1 : Méthode de Newton pour les équations ».

const strip = (s) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function normalize(text) {
  return strip(String(text ?? ""));
}

export function splitTerms(query) {
  return normalize(query).split(/\s+/).filter(Boolean);
}

/**
 * Score d'un texte pour une liste de mots (0 = pas trouvé).
 * Début du texte > début d'un mot > n'importe où.
 */
export function scoreText(text, terms) {
  if (!terms.length) return 0;
  const hay = normalize(text);
  let score = 0;
  for (const term of terms) {
    const i = hay.indexOf(term);
    if (i === -1) return 0;
    if (i === 0) score += 3;
    else if (/[\s\-_:.,'(/]/.test(hay[i - 1])) score += 2;
    else score += 1;
  }
  return score;
}

/**
 * Découpe `text` en morceaux { text, match } pour surligner chaque mot cherché.
 * Travaille caractère par caractère pour garder les accents d'origine à l'affichage.
 */
export function highlightParts(text, terms) {
  const source = String(text ?? "");
  if (!terms.length || !source) return [{ text: source, match: false }];

  // Version normalisée + position d'origine de chaque caractère normalisé
  let norm = "";
  const origin = [];
  for (let i = 0; i < source.length; i++) {
    const n = strip(source[i]);
    for (let k = 0; k < n.length; k++) {
      norm += n[k];
      origin.push(i);
    }
  }

  const marked = new Array(source.length).fill(false);
  for (const term of terms) {
    let from = 0;
    let i;
    while ((i = norm.indexOf(term, from)) !== -1) {
      for (let k = i; k < i + term.length; k++) marked[origin[k]] = true;
      from = i + term.length;
    }
  }

  const parts = [];
  for (let i = 0; i < source.length; i++) {
    const last = parts[parts.length - 1];
    if (last && last.match === marked[i]) last.text += source[i];
    else parts.push({ text: source[i], match: marked[i] });
  }
  return parts;
}

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || "");
/** Raccourci affiché dans la navbar pour ouvrir la recherche globale. */
export const SEARCH_SHORTCUT_LABEL = isMac ? "⌘ K" : "Ctrl K";
