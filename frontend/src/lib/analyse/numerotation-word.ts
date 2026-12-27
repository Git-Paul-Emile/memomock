/**
 * Numérotation automatique de Word (« liste à plusieurs niveaux »).
 *
 * Le numéro affiché devant un titre (« 1.2 », « Chapitre 3 ») n'est pas écrit dans le texte du
 * paragraphe : Word le calcule à partir de word/numbering.xml. On refait ici ce calcul, sinon un
 * document correctement numéroté paraîtrait ne pas l'être.
 *
 * Structure : un paragraphe désigne une liste (`numId`) et un niveau (`ilvl`) ; la liste renvoie à
 * une définition (`abstractNum`) qui donne, par niveau, le format, la valeur de départ et le
 * modèle du numéro (« %1.%2 »). Les listes d'une même définition partagent leurs compteurs, sauf
 * redémarrage explicite.
 */

import { attr, enfant, enfants, nombre, parser } from "./xml-word";

export interface ReferenceListe {
  numId?: string;
  niveau?: number;
}

interface NiveauListe {
  debut: number;
  format: string;
  modele: string;
  // Style de paragraphe lié à ce niveau (« Titre 2 » → niveau 1).
  style: string | null;
  // Niveau (à partir de 1) dont l'usage fait repartir le compteur ; 0 = jamais.
  repartApres: number;
  // Numérotation « légale » : tous les nombres en chiffres arabes.
  chiffres: boolean;
}

interface Liste {
  definition: string;
  niveaux: Map<number, NiveauListe>;
  redemarrages: Map<number, number>;
}

/** Référence de liste portée par des propriétés de paragraphe (`w:numPr`). */
export function lireReference(pPr: Element | null): ReferenceListe {
  const numPr = enfant(pPr, "numPr");
  return {
    numId: attr(enfant(numPr, "numId"), "val") ?? undefined,
    niveau: nombre(attr(enfant(numPr, "ilvl"), "val")),
  };
}

function lireNiveau(lvl: Element, indice: number): NiveauListe {
  const val = (nom: string) => attr(enfant(lvl, nom), "val");
  const legal = enfant(lvl, "isLgl");
  return {
    debut: nombre(val("start")) ?? 0,
    format: val("numFmt") ?? "decimal",
    modele: val("lvlText") ?? "",
    style: val("pStyle"),
    repartApres: nombre(val("lvlRestart")) ?? indice,
    chiffres: legal !== null && !["0", "false"].includes(attr(legal, "val") ?? ""),
  };
}

function lireNiveaux(parent: Element): Map<number, NiveauListe> {
  return new Map(
    enfants(parent, "lvl").map((lvl) => {
      const indice = nombre(attr(lvl, "ilvl")) ?? 0;
      return [indice, lireNiveau(lvl, indice)];
    })
  );
}

function lireListes(numberingXml: string): Map<string, Liste> {
  const racine = parser(numberingXml).documentElement;
  const definitions = new Map(
    enfants(racine, "abstractNum").map((a) => [attr(a, "abstractNumId") ?? "", a])
  );
  const listes = new Map<string, Liste>();
  for (const num of enfants(racine, "num")) {
    const numId = attr(num, "numId");
    let definition = attr(enfant(num, "abstractNumId"), "val") ?? "";
    // Une définition peut renvoyer à un style de liste, défini par une autre définition.
    const lien = attr(enfant(definitions.get(definition), "numStyleLink"), "val");
    if (lien) {
      for (const [id, a] of definitions)
        if (attr(enfant(a, "styleLink"), "val") === lien) definition = id;
    }
    const source = definitions.get(definition);
    if (!numId || !source) continue;
    const niveaux = lireNiveaux(source);
    const redemarrages = new Map<number, number>();
    for (const o of enfants(num, "lvlOverride")) {
      const indice = nombre(attr(o, "ilvl")) ?? 0;
      const lvl = enfant(o, "lvl");
      if (lvl) niveaux.set(indice, lireNiveau(lvl, indice));
      const debut = nombre(attr(enfant(o, "startOverride"), "val"));
      if (debut !== undefined) redemarrages.set(indice, debut);
    }
    listes.set(numId, { definition, niveaux, redemarrages });
  }
  return listes;
}

const ROMAINS: [number, string][] = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

function romain(n: number): string {
  let reste = n;
  let resultat = "";
  for (const [valeur, symbole] of ROMAINS) {
    while (reste >= valeur) {
      resultat += symbole;
      reste -= valeur;
    }
  }
  return resultat;
}

/** Lettres comme dans Word : A..Z, puis AA, BB... */
const lettres = (n: number) =>
  n < 1 ? "" : String.fromCharCode(65 + ((n - 1) % 26)).repeat(Math.ceil(n / 26));

export function formaterNumero(n: number, format: string): string {
  switch (format) {
    case "upperRoman":
      return romain(n);
    case "lowerRoman":
      return romain(n).toLowerCase();
    case "upperLetter":
      return lettres(n);
    case "lowerLetter":
      return lettres(n).toLowerCase();
    case "decimalZero":
      return String(n).padStart(2, "0");
    case "none":
      return "";
    default:
      return String(n);
  }
}

/**
 * Compteur à appeler pour chaque paragraphe, dans l'ordre du document. Renvoie le numéro affiché
 * par Word, ou null (paragraphe hors liste, puce).
 *
 * `styles` : style du paragraphe puis ses styles parents, avec la liste que chacun désigne.
 */
export function creerCompteur(numberingXml: string | null | undefined) {
  const listes = numberingXml ? lireListes(numberingXml) : new Map<string, Liste>();
  const compteurs = new Map<string, Map<number, number>>();
  const commencees = new Set<string>();

  return (directe: ReferenceListe, styles: { id: string; liste: ReferenceListe }[]) => {
    const style = styles.find((s) => s.liste.numId !== undefined);
    const numId = directe.numId ?? style?.liste.numId;
    const liste = numId === undefined ? undefined : listes.get(numId); // « 0 » = numérotation retirée
    if (!numId || !liste) return null;
    const lieAuStyle = [...liste.niveaux].find(([, n]) => style && n.style === style.id)?.[0];
    const indice =
      directe.niveau ??
      (directe.numId === undefined ? (lieAuStyle ?? style?.liste.niveau) : undefined) ??
      0;
    const niveau = liste.niveaux.get(indice);
    if (!niveau) return null;

    const valeurs = compteurs.get(liste.definition) ?? new Map<number, number>();
    compteurs.set(liste.definition, valeurs);
    if (!commencees.has(numId)) {
      commencees.add(numId);
      for (const [i, debut] of liste.redemarrages) valeurs.set(i, debut - 1);
    }
    valeurs.set(indice, (valeurs.get(indice) ?? niveau.debut - 1) + 1);
    for (const [i, n] of liste.niveaux) if (i > indice && indice < n.repartApres) valeurs.delete(i);

    if (niveau.format === "bullet") return null;
    const numero = niveau.modele.replace(/%(\d)/g, (_, position: string) => {
      const i = Number(position) - 1;
      const reference = liste.niveaux.get(i);
      if (!reference) return "";
      // Un niveau supérieur jamais utilisé est affiché, et compté, à sa valeur de départ.
      const valeur = valeurs.get(i) ?? reference.debut;
      valeurs.set(i, valeur);
      return formaterNumero(valeur, niveau.chiffres ? "decimal" : reference.format);
    });
    return numero.trim() || null;
  };
}
