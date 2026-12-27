/**
 * Répartition des textes à évaluer en plusieurs requêtes à l'IA.
 *
 * Une requête accepte un volume de texte limité. Un long mémoire n'est jamais coupé en silence :
 * ses parties sont réparties en lots, et une partie trop longue à elle seule est découpée en
 * extraits, tous transmis.
 */

export interface Morceau {
  partieId: string;
  indice: number;
  total: number;
  texte: string;
}

/** Découpe un texte en extraits d'au plus `max` caractères, de préférence entre deux lignes. */
export function decouper(texte: string, max: number): string[] {
  const extraits: string[] = [];
  let debut = 0;
  while (texte.length - debut > max) {
    const limite = debut + max;
    // Une coupure trop en amont donnerait des extraits minuscules : on accepte alors un espace,
    // puis, à défaut, une coupure nette.
    const separateur = ["\n", " "]
      .map((s) => texte.lastIndexOf(s, limite - 1))
      .find((position) => position > debut + max / 2);
    const fin = separateur === undefined ? limite : separateur + 1;
    extraits.push(texte.slice(debut, fin));
    debut = fin;
  }
  extraits.push(texte.slice(debut));
  return extraits;
}

/** Lots de morceaux dont le volume cumulé ne dépasse pas `max` caractères. */
export function repartirEnLots(textes: Map<string, string>, max: number): Morceau[][] {
  const lots: Morceau[][] = [];
  let volume = 0;
  for (const [partieId, texte] of textes) {
    const extraits = decouper(texte, max);
    extraits.forEach((extrait, indice) => {
      const courant = lots.at(-1);
      // Deux extraits d'une même partie porteraient le même identifiant dans la requête.
      const dejaPresente = courant?.some((m) => m.partieId === partieId);
      const morceau = { partieId, indice, total: extraits.length, texte: extrait };
      if (!courant || dejaPresente || volume + extrait.length > max) {
        lots.push([morceau]);
        volume = extrait.length;
      } else {
        courant.push(morceau);
        volume += extrait.length;
      }
    });
  }
  return lots;
}
