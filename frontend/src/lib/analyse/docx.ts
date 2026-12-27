/**
 * Lecture d'un .docx : texte (titres préfixés par « ## ») et mise en forme effective.
 *
 * Un .docx est une archive ZIP de fichiers XML (WordprocessingML). La mise en forme d'un
 * paragraphe se résout en cascade : propriétés directes du paragraphe → style du paragraphe (et
 * ses styles parents `basedOn`) → valeurs par défaut du document (`docDefaults`). On applique
 * cette cascade pour connaître la police, la taille, l'interligne, l'alignement et le retrait
 * réellement appliqués au corps du texte, puis on retient la valeur dominante.
 *
 * Le numéro automatique d'un titre est ajouté devant son texte (voir numerotation-word.ts) : le
 * texte extrait est ainsi celui que voit le lecteur.
 *
 * Fonction pure sur des chaînes XML : testable sans fichier réel.
 */

import type { MesureTitre, MiseEnForme, TitrePlan } from "@/types";

import { creerCompteur, lireReference, type ReferenceListe } from "./numerotation-word";
import { W, attr, enfant, nombre, parser } from "./xml-word";

const A = "http://schemas.openxmlformats.org/drawingml/2006/main";

const TWIPS_PAR_CM = 1440 / 2.54;
const TWIPS_PAR_MM = 1440 / 25.4;
// Un paragraphe de corps de texte fait au moins cette longueur (exclut titres, légendes, listes).
const LONGUEUR_MIN_CORPS = 80;
const LONGUEUR_MAX_TITRE = 120;

export interface FichiersDocx {
  documentXml: string;
  stylesXml?: string | null;
  themeXml?: string | null;
  appXml?: string | null;
  numberingXml?: string | null;
  // En-têtes (word/header*.xml) et pieds de page (word/footer*.xml).
  enTetesXml?: string[];
  piedsXml?: string[];
}

interface ProprietesParagraphe {
  jc?: string;
  premiereLigne?: number; // twips
  interligne?: { line: number; regle: string };
  espaceApres?: number; // twips
}

interface ProprietesTexte {
  police?: string;
  taille?: number; // demi-points
  gras?: boolean;
}

interface Style {
  id: string;
  nom: string;
  basePour?: string;
  liste: ReferenceListe;
  p: ProprietesParagraphe;
  r: ProprietesTexte;
}

function lirePPr(pPr: Element | null): ProprietesParagraphe {
  const p: ProprietesParagraphe = {};
  if (!pPr) return p;
  const jc = attr(enfant(pPr, "jc"), "val");
  if (jc) p.jc = jc;
  const ind = enfant(pPr, "ind");
  const premiere = nombre(attr(ind, "firstLine"));
  if (premiere !== undefined) p.premiereLigne = premiere;
  else if (attr(ind, "hanging") !== null) p.premiereLigne = 0;
  const spacing = enfant(pPr, "spacing");
  const line = nombre(attr(spacing, "line"));
  if (line !== undefined) p.interligne = { line, regle: attr(spacing, "lineRule") ?? "auto" };
  const apres = nombre(attr(spacing, "after"));
  if (apres !== undefined) p.espaceApres = apres;
  return p;
}

function lireRPr(
  rPr: Element | null,
  theme: { majeure: string | null; mineure: string | null }
): ProprietesTexte {
  const r: ProprietesTexte = {};
  if (!rPr) return r;
  const fonts = enfant(rPr, "rFonts");
  if (fonts) {
    const direct = attr(fonts, "ascii") ?? attr(fonts, "hAnsi");
    const themeAttr = attr(fonts, "asciiTheme") ?? attr(fonts, "hAnsiTheme");
    if (direct) r.police = direct;
    else if (themeAttr)
      r.police = (themeAttr.startsWith("major") ? theme.majeure : theme.mineure) ?? undefined;
  }
  const sz = nombre(attr(enfant(rPr, "sz"), "val"));
  if (sz !== undefined) r.taille = sz;
  const b = enfant(rPr, "b");
  if (b) r.gras = attr(b, "val") !== "0" && attr(b, "val") !== "false";
  return r;
}

function lireTheme(themeXml?: string | null): { majeure: string | null; mineure: string | null } {
  if (!themeXml) return { majeure: null, mineure: null };
  const doc = parser(themeXml);
  const police = (nom: string) =>
    doc
      .getElementsByTagNameNS(A, nom)[0]
      ?.getElementsByTagNameNS(A, "latin")[0]
      ?.getAttribute("typeface") ?? null;
  return { majeure: police("majorFont"), mineure: police("minorFont") };
}

function lireStyles(stylesXml: string | null | undefined, theme: ReturnType<typeof lireTheme>) {
  const styles = new Map<string, Style>();
  let defautP: ProprietesParagraphe = {};
  let defautR: ProprietesTexte = {};
  let styleParDefaut: string | null = null;
  if (!stylesXml) return { styles, defautP, defautR, styleParDefaut };
  const doc = parser(stylesXml);
  const docDefaults = doc.getElementsByTagNameNS(W, "docDefaults")[0];
  if (docDefaults) {
    defautP = lirePPr(enfant(enfant(docDefaults, "pPrDefault"), "pPr"));
    defautR = lireRPr(enfant(enfant(docDefaults, "rPrDefault"), "rPr"), theme);
  }
  for (const s of Array.from(doc.getElementsByTagNameNS(W, "style"))) {
    if (attr(s, "type") !== "paragraph") continue;
    const id = attr(s, "styleId");
    if (!id) continue;
    if (attr(s, "default") === "1" || attr(s, "default") === "true") styleParDefaut = id;
    styles.set(id, {
      id,
      nom: attr(enfant(s, "name"), "val") ?? id,
      basePour: attr(enfant(s, "basedOn"), "val") ?? undefined,
      liste: lireReference(enfant(s, "pPr")),
      p: lirePPr(enfant(s, "pPr")),
      r: lireRPr(enfant(s, "rPr"), theme),
    });
  }
  return { styles, defautP, defautR, styleParDefaut };
}

/** Texte d'un paragraphe : tabulations et sauts de ligne conservés (utiles aux sommaires). */
export function texteParagraphe(p: Element): string {
  let texte = "";
  for (const el of Array.from(p.getElementsByTagNameNS(W, "*"))) {
    if (el.localName === "t") texte += el.textContent ?? "";
    else if (el.localName === "tab") texte += "\t";
    else if (el.localName === "br" || el.localName === "cr") texte += " ";
  }
  return texte.replace(/[  ]{2,}/g, " ").trim();
}

function estStyleDeTitre(style: Style | undefined): boolean {
  if (!style) return false;
  return /^(heading|titre|title)\s?\d/i.test(style.nom) || /^(heading|titre)\d/i.test(style.id);
}

/** Niveau d'un style de titre (« heading 2 », « Titre 2 » → 2). */
function niveauDeTitre(style: Style | undefined): number | null {
  const motif = /^(?:heading|titre|title)\s?(\d)/i;
  const niveau = style && (motif.exec(style.nom) ?? motif.exec(style.id))?.[1];
  return niveau ? Number(niveau) : null;
}

function estStyleSommaire(style: Style | undefined): boolean {
  if (!style) return false;
  return /^(toc|tm)\s?\d/i.test(style.nom) || /^(toc|tm)\d/i.test(style.id);
}

function dominant<T>(valeurs: T[]): T | null {
  if (valeurs.length === 0) return null;
  const comptes = new Map<T, number>();
  for (const v of valeurs) comptes.set(v, (comptes.get(v) ?? 0) + 1);
  return [...comptes.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

function dominantPondere(valeurs: { cle: string; poids: number }[]): string | null {
  const totaux = new Map<string, number>();
  for (const { cle, poids } of valeurs) totaux.set(cle, (totaux.get(cle) ?? 0) + poids);
  return [...totaux.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function arrondi(n: number, decimales = 2): number {
  const f = 10 ** decimales;
  return Math.round(n * f) / f;
}

export interface ResultatDocx {
  texte: string;
  miseEnForme: MiseEnForme;
}

export function analyserDocx(fichiers: FichiersDocx): ResultatDocx {
  const theme = lireTheme(fichiers.themeXml);
  const { styles, defautP, defautR, styleParDefaut } = lireStyles(fichiers.stylesXml, theme);
  const doc = parser(fichiers.documentXml);

  const chaine = (id: string | null): Style[] => {
    const resultat: Style[] = [];
    let courant = id ? styles.get(id) : undefined;
    const vus = new Set<string>();
    while (courant && !vus.has(courant.id)) {
      resultat.push(courant);
      vus.add(courant.id);
      courant = courant.basePour ? styles.get(courant.basePour) : undefined;
    }
    return resultat;
  };

  const pEffectif = <K extends keyof ProprietesParagraphe>(
    direct: ProprietesParagraphe,
    stylesP: Style[],
    cle: K
  ) => direct[cle] ?? stylesP.find((s) => s.p[cle] !== undefined)?.p[cle] ?? defautP[cle];
  const rEffectif = <K extends keyof ProprietesTexte>(
    direct: ProprietesTexte,
    stylesP: Style[],
    cle: K
  ) => direct[cle] ?? stylesP.find((s) => s.r[cle] !== undefined)?.r[cle] ?? defautR[cle];

  const lignes: string[] = [];
  const jcs: string[] = [];
  const retraits: boolean[] = [];
  const valeursRetrait: number[] = [];
  const interlignes: number[] = [];
  const espacesApres: number[] = [];
  const polices: { cle: string; poids: number }[] = [];
  const tailles: { cle: string; poids: number }[] = [];
  const mesuresTitres = new Map<string, MesureTitre>();
  const plan: TitrePlan[] = [];
  const numeroter = creerCompteur(fichiers.numberingXml);
  let titres = 0;
  let titresStyles = 0;

  for (const p of Array.from(doc.getElementsByTagNameNS(W, "p"))) {
    const pPr = enfant(p, "pPr");
    const direct = lirePPr(pPr);
    const styleId = attr(enfant(pPr, "pStyle"), "val") ?? styleParDefaut;
    const stylesP = chaine(styleId);
    const style = stylesP[0];
    // Compté même pour un paragraphe vide : Word lui attribue aussi un numéro.
    const numero = numeroter(lireReference(pPr), stylesP);
    const texte = texteParagraphe(p);
    if (!texte) continue;
    const runs = Array.from(p.getElementsByTagNameNS(W, "r"));
    const proprietesRuns = runs.map((r) => ({
      r: lireRPr(enfant(r, "rPr"), theme),
      longueur: Array.from(r.getElementsByTagNameNS(W, "t")).reduce(
        (n, t) => n + (t.textContent?.length ?? 0),
        0
      ),
    }));

    const toutEnGras =
      proprietesRuns.length > 0 &&
      proprietesRuns.every(
        ({ r, longueur }) => longueur === 0 || (rEffectif(r, stylesP, "gras") ?? false)
      );
    const tailleMax = Math.max(
      0,
      ...proprietesRuns.map(({ r }) => rEffectif(r, stylesP, "taille") ?? 0)
    );
    const titreParStyle = estStyleDeTitre(stylesP.find((s) => estStyleDeTitre(s)) ?? style);
    const ressembleTitre =
      texte.length <= LONGUEUR_MAX_TITRE &&
      !/[.;,:]$/.test(texte) &&
      (titreParStyle || (toutEnGras && (tailleMax >= 28 || texte === texte.toUpperCase())));
    const estSommaire = estStyleSommaire(style);
    const dansTableau = p.parentElement?.localName === "tc";

    if (ressembleTitre && !estSommaire && !dansTableau) {
      titres += 1;
      if (titreParStyle) titresStyles += 1;
      const titre = numero ? `${numero} ${texte}` : texte;
      const niveau = niveauDeTitre(stylesP.find((s) => estStyleDeTitre(s)));
      if (niveau !== null) {
        plan.push({ niveau, titre });
        // Police et taille du passage le plus long du titre.
        const principal = [...proprietesRuns].sort((a, b) => b.longueur - a.longueur)[0]?.r ?? {};
        const police = rEffectif(principal, stylesP, "police") ?? null;
        const taillePt = (rEffectif(principal, stylesP, "taille") ?? 20) / 2;
        const cle = `${niveau}|${police}|${taillePt}`;
        const mesure = mesuresTitres.get(cle);
        if (mesure) mesure.nombre += 1;
        else mesuresTitres.set(cle, { niveau, police, taillePt, nombre: 1, exemple: titre });
      }
      lignes.push(`## ${titre}`);
      continue;
    }
    lignes.push(texte);

    if (estSommaire || dansTableau || texte.length < LONGUEUR_MIN_CORPS) continue;
    // Paragraphe de corps de texte : il compte dans les statistiques de mise en forme.
    jcs.push(pEffectif(direct, stylesP, "jc") ?? "left");
    const retrait = pEffectif(direct, stylesP, "premiereLigne") ?? 0;
    retraits.push(retrait > 0);
    if (retrait > 0) valeursRetrait.push(arrondi(retrait / TWIPS_PAR_CM, 2));
    const interligne = pEffectif(direct, stylesP, "interligne");
    if (interligne && interligne.regle === "auto")
      interlignes.push(arrondi(interligne.line / 240, 2));
    else if (!interligne) interlignes.push(1);
    espacesApres.push(Math.round((pEffectif(direct, stylesP, "espaceApres") ?? 0) / 20));
    for (const { r, longueur } of proprietesRuns) {
      if (longueur === 0) continue;
      const police = rEffectif(r, stylesP, "police");
      if (police) polices.push({ cle: police, poids: longueur });
      // Sans taille définie nulle part, Word applique 10 pt (20 demi-points).
      tailles.push({ cle: String(rEffectif(r, stylesP, "taille") ?? 20), poids: longueur });
    }
  }

  // Section finale du document : format et marges.
  const sections = doc.getElementsByTagNameNS(W, "sectPr");
  const sectPr = sections[sections.length - 1] ?? null;
  const pgSz = enfant(sectPr, "pgSz");
  const pgMar = enfant(sectPr, "pgMar");
  const largeur = nombre(attr(pgSz, "w"));
  const hauteur = nombre(attr(pgSz, "h"));
  const marge = (nom: string) => arrondi(Math.abs(nombre(attr(pgMar, nom)) ?? 0) / TWIPS_PAR_CM, 2);

  const champPage = (xml: string) => /w:instr="\s*PAGE\b|<w:instrText[^>]*>\s*PAGE\b/i.test(xml);
  const dansPied = (fichiers.piedsXml ?? []).some(champPage);
  const dansEnTete = (fichiers.enTetesXml ?? []).some(champPage);
  const numerotation = dansPied || dansEnTete || champPage(fichiers.documentXml);

  const pagesTexte = fichiers.appXml
    ? /<Pages>(\d+)<\/Pages>/.exec(fichiers.appXml)?.[1]
    : undefined;
  const nbCorps = jcs.length;
  const tailleDominante = dominantPondere(tailles);

  return {
    texte: lignes.join("\n"),
    miseEnForme: {
      format: "docx",
      pages: pagesTexte ? Number(pagesTexte) : null,
      largeurPageMm: largeur !== undefined ? Math.round(largeur / TWIPS_PAR_MM) : null,
      hauteurPageMm: hauteur !== undefined ? Math.round(hauteur / TWIPS_PAR_MM) : null,
      margesCm: pgMar
        ? {
            haut: marge("top"),
            bas: marge("bottom"),
            gauche: marge("left"),
            droite: marge("right"),
            reliure: marge("gutter"),
          }
        : null,
      police:
        nbCorps > 0
          ? {
              nom: dominantPondere(polices),
              tailleDominantePt: tailleDominante ? Number(tailleDominante) / 2 : null,
            }
          : null,
      interligneDominant: dominant(interlignes),
      partJustifiee:
        nbCorps > 0
          ? arrondi(jcs.filter((j) => j === "both" || j === "distribute").length / nbCorps)
          : null,
      partRetraitPremiereLigne:
        nbCorps > 0 ? arrondi(retraits.filter(Boolean).length / nbCorps) : null,
      espacementApresDominantPt: dominant(espacesApres),
      numerotationPages: numerotation,
      positionNumerotation: dansPied ? "pied" : dansEnTete ? "entete" : null,
      retraitDominantCm: dominant(valeursRetrait),
      titres: [...mesuresTitres.values()].sort((a, b) => a.niveau - b.niveau),
      plan,
      partTitresStyles: titres > 0 ? arrondi(titresStyles / titres) : null,
    },
  };
}
