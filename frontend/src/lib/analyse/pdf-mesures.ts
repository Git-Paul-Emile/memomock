/**
 * Mesure de la mise en page d'un PDF à partir de la position du texte.
 *
 * Un PDF ne conserve pas les styles (pas de « Normal 12 pt, interligne 1,5 ») : il contient du
 * texte placé à des coordonnées précises, avec sa police et sa taille. pdf.js fournit ces
 * informations ; on en déduit la police et la taille dominantes, les marges (limites du bloc de
 * texte), l'interligne (écart entre lignes successives), la justification (alignement des fins
 * de ligne), le retrait de première ligne et l'espacement entre paragraphes.
 *
 * Ce sont des ESTIMATIONS : un bloc de texte peut ne pas atteindre la marge, l'interligne réel
 * dépend de la police. Les règles qui les utilisent appliquent donc une tolérance plus large
 * (voir verifications.ts, `estimee`).
 *
 * Unités : points PDF (1 pt = 1/72 pouce), origine en bas à gauche de la page.
 */

import type { MiseEnForme } from "@/types";

export interface LignePdf {
  x: number;
  y: number; // ligne de base
  largeur: number;
  taille: number;
  police: string | null;
  texte: string;
}

export interface PagePdf {
  largeur: number;
  hauteur: number;
  lignes: LignePdf[];
}

const CM_PAR_POINT = 2.54 / 72;
// Hauteur d'une ligne en interligne simple pour les polices usuelles (Times, Arial) : ~1,15 fois
// la taille du corps.
const HAUTEUR_LIGNE_SIMPLE = 1.15;
const MOTIF_NUMERO_PAGE = /^(page\s*)?\d{1,3}(\s*(\/|sur)\s*\d{1,3})?$/i;

const arrondi = (n: number, pas: number) => Math.round(n / pas) * pas;
const cm = (points: number) => Math.round(points * CM_PAR_POINT * 100) / 100;

function modePondere<T extends string | number>(valeurs: { cle: T; poids: number }[]): T | null {
  const totaux = new Map<T, number>();
  for (const { cle, poids } of valeurs) totaux.set(cle, (totaux.get(cle) ?? 0) + poids);
  return [...totaux.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function quantile(valeurs: number[], q: number): number | null {
  if (valeurs.length === 0) return null;
  const tries = [...valeurs].sort((a, b) => a - b);
  return tries[Math.min(tries.length - 1, Math.floor(q * tries.length))];
}

/** « ABCDEF+TimesNewRomanPSMT » → « Times New Roman ». */
export function nomPolicePdf(brut: string | null | undefined): string | null {
  if (!brut) return null;
  const nom = brut
    .replace(/^[A-Z]{6}\+/, "")
    .replace(/[,-](Regular|Roman|Book|Normal)$/i, "")
    .replace(/(PSMT|PS|MT)$/, "")
    .replace(/[-_,]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();
  return nom || null;
}

export type MesuresPdf = Pick<
  MiseEnForme,
  | "margesCm"
  | "police"
  | "interligneDominant"
  | "partJustifiee"
  | "partRetraitPremiereLigne"
  | "espacementApresDominantPt"
  | "retraitDominantCm"
  | "positionNumerotation"
>;

export function mesurerPdf(pages: PagePdf[]): MesuresPdf {
  // Emplacement des numéros de page : ligne ne contenant qu'un numéro, en haut ou en bas.
  let numerosEnBas = 0;
  let numerosEnHaut = 0;
  for (const page of pages) {
    for (const l of page.lignes) {
      if (!MOTIF_NUMERO_PAGE.test(l.texte.trim())) continue;
      if (l.y < page.hauteur * 0.15) numerosEnBas += 1;
      else if (l.y > page.hauteur * 0.85) numerosEnHaut += 1;
    }
  }
  const positionNumerotation: MiseEnForme["positionNumerotation"] =
    numerosEnBas + numerosEnHaut === 0 ? null : numerosEnBas >= numerosEnHaut ? "pied" : "entete";

  // La page de garde a une mise en page propre : elle est exclue des mesures.
  const pagesCorps = (pages.length > 1 ? pages.slice(1) : pages)
    .map((p) => ({
      ...p,
      lignes: p.lignes.filter((l) => l.texte.trim() && !MOTIF_NUMERO_PAGE.test(l.texte.trim())),
    }))
    .filter((p) => p.lignes.length > 0);
  const toutes = pagesCorps.flatMap((p) => p.lignes);
  const vide: MesuresPdf = {
    margesCm: null,
    police: null,
    interligneDominant: null,
    partJustifiee: null,
    partRetraitPremiereLigne: null,
    espacementApresDominantPt: null,
    retraitDominantCm: null,
    positionNumerotation,
  };
  if (toutes.length === 0) return vide;

  const tailleCorps = modePondere(
    toutes.map((l) => ({ cle: arrondi(l.taille, 0.5), poids: l.texte.length }))
  );
  if (tailleCorps === null) return vide;
  const aLaTailleDuCorps = (l: LignePdf) => Math.abs(l.taille - tailleCorps) < 0.6;
  // Ligne de corps de texte « pleine » (police, alignement). Les dernières lignes de paragraphe,
  // souvent courtes, gardent la taille du corps et servent à repérer les fins de paragraphe.
  const estCorps = (l: LignePdf) => aLaTailleDuCorps(l) && l.texte.trim().length >= 20;
  const corps = toutes.filter(estCorps);

  const police = modePondere(
    corps.filter((l) => l.police).map((l) => ({ cle: l.police as string, poids: l.texte.length }))
  );

  // Marges : limites du texte, page par page. Les pages courtes (fin de chapitre) ou commençant
  // plus bas (début de chapitre) faussent le haut et le bas : on retient les pages les plus pleines.
  const gauches: number[] = [];
  const droites: number[] = [];
  const hauts: number[] = [];
  const bas: number[] = [];
  const interlignes: { cle: number; poids: number }[] = [];
  const espaces: { cle: number; poids: number }[] = [];
  let lignesLongues = 0;
  let lignesAlignees = 0;
  let debutsParagraphe = 0;
  let debutsEnRetrait = 0;
  const valeursRetrait: { cle: number; poids: number }[] = [];

  for (const page of pagesCorps) {
    const lignes = [...page.lignes].sort((a, b) => b.y - a.y);
    const gauche = Math.min(...lignes.map((l) => l.x));
    const droite = Math.max(...lignes.map((l) => l.x + l.largeur));
    gauches.push(gauche);
    droites.push(page.largeur - droite);
    hauts.push(page.hauteur - Math.max(...lignes.map((l) => l.y + 0.75 * l.taille)));
    bas.push(Math.min(...lignes.map((l) => l.y - 0.22 * l.taille)));

    const lignesCorps = lignes.filter(aLaTailleDuCorps);
    const largeurTexte = droite - gauche;
    const ecartNormal = quantile(
      lignesCorps
        .slice(1)
        .map((l, i) => lignesCorps[i].y - l.y)
        .filter((d) => d > 0),
      0.3
    );
    lignesCorps.forEach((ligne, i) => {
      const finLigne = ligne.x + ligne.largeur;
      if (estCorps(ligne) && ligne.largeur >= 0.6 * largeurTexte) {
        lignesLongues += 1;
        if (Math.abs(finLigne - droite) <= 3) lignesAlignees += 1;
      }
      const precedente = lignesCorps[i - 1];
      if (!precedente) return;
      const ecart = precedente.y - ligne.y;
      if (ecart > 0.9 * tailleCorps && ecart < 3 * tailleCorps) {
        interlignes.push({
          cle: arrondi(ecart / (tailleCorps * HAUTEUR_LIGNE_SIMPLE), 0.05),
          poids: 1,
        });
      }
      // Début de paragraphe : la ligne précédente s'arrête nettement avant la marge droite.
      const finPrecedente = precedente.x + precedente.largeur;
      if (finPrecedente < droite - 0.15 * largeurTexte && ecart < 4 * tailleCorps) {
        debutsParagraphe += 1;
        const retrait = ligne.x - gauche;
        if (retrait > 0.4 / CM_PAR_POINT && retrait < 2.5 / CM_PAR_POINT) {
          debutsEnRetrait += 1;
          valeursRetrait.push({ cle: Math.round(retrait * CM_PAR_POINT * 20) / 20, poids: 1 });
        }
        if (ecartNormal !== null && ecart >= ecartNormal) {
          espaces.push({ cle: Math.max(0, Math.round(ecart - ecartNormal)), poids: 1 });
        }
      }
    });
  }

  const gauche = quantile(gauches, 0.5);
  const droite = quantile(droites, 0.5);
  const haut = quantile(hauts, 0.2);
  const basMesure = quantile(bas, 0.2);

  return {
    margesCm:
      gauche !== null && droite !== null && haut !== null && basMesure !== null
        ? { haut: cm(haut), bas: cm(basMesure), gauche: cm(gauche), droite: cm(droite), reliure: 0 }
        : null,
    police: { nom: nomPolicePdf(police), tailleDominantePt: tailleCorps },
    interligneDominant: modePondere(interlignes),
    partJustifiee:
      lignesLongues >= 10 ? Math.round((lignesAlignees / lignesLongues) * 100) / 100 : null,
    partRetraitPremiereLigne:
      debutsParagraphe >= 5 ? Math.round((debutsEnRetrait / debutsParagraphe) * 100) / 100 : null,
    espacementApresDominantPt: espaces.length >= 5 ? modePondere(espaces) : null,
    retraitDominantCm: valeursRetrait.length >= 3 ? modePondere(valeursRetrait) : null,
    positionNumerotation,
  };
}
