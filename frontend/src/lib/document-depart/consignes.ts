/**
 * Consignes du document de départ : elles occupent la place du texte à écrire. Leur forme fixe
 * (« [À écrire : …] ») permet de signaler celles qui restent dans un document déposé.
 */

export type GenreConsigne = "À écrire" | "À respecter" | "Aide";

// « [À compléter] » aussi : beaucoup d'étudiants l'écrivent eux-mêmes comme aide-mémoire.
const MOTIF = /\[(?:À (?:écrire|respecter|compléter)|Aide :)[^\]]*\]/gu;

export const consigne = (texte: string, genre: GenreConsigne = "À écrire") =>
  `[${genre} : ${texte.trim().replace(/\[/g, "(").replace(/\]/g, ")")}]`;

/** Consignes encore présentes dans un texte. */
export const consignesOubliees = (texte: string): string[] => texte.match(MOTIF) ?? [];
