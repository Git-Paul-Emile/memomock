/**
 * Localisation d'un extrait dans un texte, pour surligner l'emplacement d'une erreur en rouge
 * (MVP, point 7.1). Tolère les différences d'espaces et de retours à la ligne.
 */

export function localiser(
  texte: string,
  extrait: string | null | undefined
): { debut: number; fin: number } | null {
  if (!extrait?.trim()) return null;
  const exact = texte.indexOf(extrait);
  if (exact !== -1) return { debut: exact, fin: exact + extrait.length };
  const mots = extrait
    .trim()
    .split(/\s+/)
    .map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (mots.length === 0) return null;
  const m = new RegExp(mots.join("\\s+")).exec(texte);
  return m ? { debut: m.index, fin: m.index + m[0].length } : null;
}
