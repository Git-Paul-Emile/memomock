/**
 * Écriture du document de départ au format Word (.docx) : une archive ZIP de fichiers XML
 * (WordprocessingML, norme ISO/IEC 29500). Les styles portent la mise en page demandée par le
 * profil ; l'étudiant n'a donc rien à régler. L'ordre des éléments est imposé par la norme.
 */

import { FORMATS_PAGE, optionParId } from "@/lib/regles/bibliotheque";
import { parametresEffectifs } from "@/lib/regles/consignes";
import { reglesDuProfil } from "@/lib/regles/profil";
import type { DecorGarde, PageGarde, ProfilPedagogique } from "@/types";

import type { Bloc, PlanDocument } from "./contenu";
import { DECOR_VIDE, MARGE_CADRE, rangeeImages, type ImagePlacee } from "./decor";
import {
  MODELES_GARDE,
  lignesGarde,
  tailleLigne,
  textesGarde,
  type IdentiteMemoire,
  type LigneGarde,
} from "./page-garde";

const twips = (cm: number) => Math.round((cm / 2.54) * 1440);
const demiPoints = (pt: number) => Math.round(pt * 2);

export interface MiseEnPage {
  largeur: number; // twips
  hauteur: number;
  marges: { haut: number; bas: number; gauche: number; droite: number; reliure: number };
  police: string;
  taille: number; // points
  titres: { police: string; taille: number }[];
  interligne: number;
  justifie: boolean;
  apres: number; // points
  retrait: number; // twips
  numeroEnHaut: boolean;
  romain: boolean;
}

/**
 * Mise en page demandée par le profil. Une option qu'il n'applique pas garde sa valeur habituelle,
 * sauf le retrait de première ligne : sans demande, il n'y en a pas.
 */
export function miseEnPageDuProfil(profil: ProfilPedagogique): MiseEnPage {
  const actives = new Map(reglesDuProfil(profil).map((r) => [r.regle.id, r.parametres]));
  const valeurs = (id: string) =>
    actives.get(id) ?? parametresEffectifs(optionParId(id)!, null, profil.niveau);
  const format = FORMATS_PAGE[valeurs("PRE-FORMAT").format] ?? FORMATS_PAGE.A4;
  const marges = valeurs("PRE-MARGES");
  const titres = valeurs("PRE-POLICE-TITRES");
  const cm = (cle: string) => twips(Number(marges[cle]));
  return {
    largeur: twips(format.largeur / 10),
    hauteur: twips(format.hauteur / 10),
    marges: {
      haut: cm("haut"),
      bas: cm("bas"),
      gauche: cm("gauche"),
      droite: cm("droite"),
      reliure: cm("reliure"),
    },
    police: valeurs("PRE-POLICE").police,
    taille: Number(valeurs("PRE-POLICE").taille),
    titres: [1, 2, 3].map((n) => ({
      police: titres[`police${n}`],
      taille: Number(titres[`taille${n}`]),
    })),
    interligne: Number(valeurs("PRE-INTERLIGNE").interligne),
    justifie: valeurs("PRE-ALIGNEMENT").alignement !== "gauche",
    apres: Number(valeurs("PRE-ESPACEMENT").apres),
    retrait: actives.has("PRE-RETRAIT") ? twips(Number(valeurs("PRE-RETRAIT").retrait)) : 0,
    numeroEnHaut: valeurs("PRE-PAGINATION").position === "entete",
    romain: valeurs("PRE-TITRES").numerotation === "romaine",
  };
}

// --- XML -----------------------------------------------------------------------------------

const ENTETE_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const RELATIONS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

/** Texte sûr dans du XML : caractères réservés échappés, caractères de contrôle retirés. */
const echapper = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const polices = (nom: string) => {
  const p = echapper(nom);
  return `<w:rFonts w:ascii="${p}" w:hAnsi="${p}" w:eastAsia="${p}" w:cs="${p}"/>`;
};
const taille = (pt: number) =>
  `<w:sz w:val="${demiPoints(pt)}"/><w:szCs w:val="${demiPoints(pt)}"/>`;
const passage = (texte: string, rPr = "") =>
  `<w:r>${rPr && `<w:rPr>${rPr}</w:rPr>`}<w:t xml:space="preserve">${echapper(texte)}</w:t></w:r>`;
const paragraphe = (contenu: string, pPr = "") =>
  `<w:p>${pPr && `<w:pPr>${pPr}</w:pPr>`}${contenu}</w:p>`;
const style = (id: string) => `<w:pStyle w:val="${id}"/>`;
const AIDE = '<w:rStyle w:val="Consigne"/>';

let identifiant = 0;
/**
 * Consigne à remplacer : un clic la sélectionne en entier, et ce que l'étudiant tape prend sa
 * place avec la mise en forme normale (contrôle de contenu temporaire de Word).
 */
const zone = (contenu: string) =>
  `<w:sdt><w:sdtPr><w:alias w:val="À écrire"/><w:id w:val="${++identifiant}"/><w:temporary/><w:showingPlcHdr/></w:sdtPr><w:sdtContent>${contenu}</w:sdtContent></w:sdt>`;

const NUMEROTATION = 1;

function blocXml(bloc: Bloc): string {
  switch (bloc.type) {
    case "titre": {
      const numPr = bloc.chapitre
        ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${NUMEROTATION}"/></w:numPr>`
        : "";
      return paragraphe(
        passage(bloc.texte),
        style(bloc.horsSommaire ? "Titre1horssommaire" : "Titre1") +
          (bloc.nouvellePage ? "<w:pageBreakBefore/>" : "") +
          numPr
      );
    }
    case "consignes":
      return zone(bloc.textes.map((t) => paragraphe(passage(t, AIDE))).join(""));
    case "ligne":
      return paragraphe(
        passage(bloc.libelle, "<w:b/>") + zone(passage(bloc.consigne, AIDE)),
        style("Sansretrait")
      );
    case "champ":
      return paragraphe(
        '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
          `<w:r><w:instrText xml:space="preserve"> ${echapper(bloc.instruction)} </w:instrText></w:r>` +
          '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
          passage(bloc.consigne, AIDE) +
          '<w:r><w:fldChar w:fldCharType="end"/></w:r>',
        style("TM1")
      );
  }
}

function filetsXml(filets: LigneGarde["filets"], couleur: string): string {
  if (!filets) return "";
  const trait = (cote: string) =>
    `<w:${cote} w:val="single" w:sz="8" w:space="10" w:color="${couleur}"/>`;
  const cotes = {
    cadre: ["top", "left", "bottom", "right"],
    haut: ["top"],
    bas: ["bottom"],
    "haut-bas": ["top", "bottom"],
  }[filets];
  return `<w:pBdr>${cotes.map(trait).join("")}</w:pBdr>`;
}

const couleurSure = (couleur: string) => (/^[0-9A-F]{6}$/i.test(couleur) ? couleur : "000000");

const relationImage = (image: ImagePlacee) => `rId_${image.id}`;
const extensionImage = (image: ImagePlacee) =>
  image.donnees.startsWith("data:image/png") ? "png" : "jpeg";
const cheminImage = (image: ImagePlacee) => `media/${image.id}.${extensionImage(image)}`;

function imageXml(image: ImagePlacee, numero: number, echelle: number): string {
  // Word mesure les images en EMU : 12 700 par point.
  const taille = [image.largeur, image.hauteur].map((n) => Math.round(n * echelle * 12700));
  const [cx, cy] = taille;
  const dessin = "http://schemas.openxmlformats.org/drawingml/2006";
  const proprietes = `id="${numero}" name="${image.id}" descr="${echapper(image.description)}"`;
  return (
    `<w:r><w:drawing><wp:inline xmlns:wp="${dessin}/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr ${proprietes}/>` +
    `<a:graphic xmlns:a="${dessin}/main"><a:graphicData uri="${dessin}/picture"><pic:pic xmlns:pic="${dessin}/picture"><pic:nvPicPr><pic:cNvPr ${proprietes}/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${relationImage(image)}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
  );
}

/** Logos et drapeau : un tableau sans bordure les garde alignés dans Word. */
function rangeeXml(
  cases: ReturnType<typeof rangeeImages>,
  page: MiseEnPage,
  echelle: number
): string {
  if (cases.length === 0) return "";
  const { gauche, droite, reliure } = page.marges;
  const largeur = Math.floor((page.largeur - gauche - droite - reliure) / cases.length);
  const cellule = cases.map(({ alignement, image }, i) => {
    // Une page étroite ne doit pas couper un logo large.
    const reduction = image ? Math.min(echelle, (largeur / 20 - 6) / image.largeur) : 1;
    return paragraphe(
      image ? imageXml(image, i + 1, reduction) : "",
      `${style("Pagedegarde")}<w:jc w:val="${alignement}"/>`
    );
  });
  if (cellule.length === 1) return cellule[0];
  const bord = (cote: string) => `<w:${cote} w:w="0" w:type="dxa"/>`;
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${largeur * cases.length}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar>${bord("left")}${bord("right")}</w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${`<w:gridCol w:w="${largeur}"/>`.repeat(cases.length)}</w:tblGrid><w:tr>` +
    cellule
      .map(
        (c) =>
          `<w:tc><w:tcPr><w:tcW w:w="${largeur}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${c}</w:tc>`
      )
      .join("") +
    "</w:tr></w:tbl>"
  );
}

function pageDeGardeXml(
  garde: PageGarde,
  decor: DecorGarde,
  identite: IdentiteMemoire,
  page: MiseEnPage
): string {
  const modele = modeleDe(garde);
  const images = rangeeImages(decor, modele);
  const textes = textesGarde(garde, identite);
  // Les espacements sont prévus pour une page A4 avec des marges de 2,5 cm.
  const utile = page.hauteur - page.marges.haut - page.marges.bas;
  const echelle = Math.min(1, utile / (twips(29.7) - 2 * twips(2.5)));
  const lignes = lignesGarde(modele, garde, images.length > 0)
    .filter((l) => textes[l.champ])
    .map((l) =>
      paragraphe(
        passage(textes[l.champ], taille(tailleLigne(l, textes[l.champ]) * echelle)),
        style("Pagedegarde") +
          filetsXml(l.filets, couleurSure(decor.couleurFilets)) +
          `<w:spacing w:before="${Math.round(l.avant * 20 * echelle)}"/>` +
          // Un cadre dépasse du texte : il est ramené dans les marges.
          (l.filets === "cadre" ? '<w:ind w:left="240" w:right="240" w:firstLine="0"/>' : "") +
          `<w:jc w:val="${l.alignement}"/>`
      )
    )
    .join("");
  return rangeeXml(images, page, echelle) + lignes;
}

const modeleDe = (garde: PageGarde) =>
  MODELES_GARDE.find((m) => m.id === garde.modele) ?? MODELES_GARDE[0];

function cadreXml({ cadre, couleurCadre }: DecorGarde): string {
  if (cadre === "aucun") return "";
  const trait = (cote: string) =>
    `<w:${cote} w:val="${cadre === "double" ? "double" : "single"}" w:sz="12" w:space="${MARGE_CADRE}" w:color="${couleurSure(couleurCadre)}"/>`;
  return `<w:pgBorders w:offsetFrom="page">${["top", "left", "bottom", "right"].map(trait).join("")}</w:pgBorders>`;
}

function documentXml(
  plan: PlanDocument,
  garde: string,
  decor: DecorGarde,
  page: MiseEnPage
): string {
  const { marges } = page;
  // L'en-tête et le pied restent dans la marge, même étroite.
  const distance = (marge: number) => Math.min(708, Math.round(marge / 2));
  const lieu = page.numeroEnHaut ? "header" : "footer";
  const section = (reference: string, bordures: string) =>
    `<w:sectPr>${reference}<w:pgSz w:w="${page.largeur}" w:h="${page.hauteur}"/>` +
    `<w:pgMar w:top="${marges.haut}" w:right="${marges.droite}" w:bottom="${marges.bas}" w:left="${marges.gauche}" w:header="${distance(marges.haut)}" w:footer="${distance(marges.bas)}" w:gutter="${marges.reliure}"/>` +
    `${bordures}</w:sectPr>`;
  // La page de garde a sa propre section : ni numéro de page, ni cadre sur les pages suivantes.
  const sectionGarde = plan.pageDeGarde ? section("", cadreXml(decor)) : "";
  if (plan.blocs.length === 0) return corps(`${garde}${sectionGarde}`);
  const finGarde =
    sectionGarde &&
    paragraphe(
      "",
      `${style("Pagedegarde")}<w:spacing w:line="20" w:lineRule="exact"/>${sectionGarde}`
    );
  const blocs = plan.blocs.map((b, i) =>
    // Le premier titre est déjà en haut d'une page.
    blocXml(i === 0 && b.type === "titre" ? { ...b, nouvellePage: false } : b)
  );
  const reference = `<w:${lieu}Reference w:type="default" r:id="rIdNumero"/>`;
  return corps(`${garde}${finGarde}${blocs.join("")}${section(reference, "")}`);
}

const corps = (contenu: string) =>
  `${ENTETE_XML}<w:document ${W} ${R}><w:body>${contenu}</w:body></w:document>`;

function stylesXml(page: MiseEnPage): string {
  const largeurTexte = page.largeur - page.marges.gauche - page.marges.droite - page.marges.reliure;
  const paragrapheStyle = (
    id: string,
    nom: string,
    base: string | null,
    pPr: string,
    rPr = "",
    suite = "",
    options = "<w:qFormat/>"
  ) =>
    `<w:style w:type="paragraph" ${id === "Normal" ? 'w:default="1" ' : ""}w:styleId="${id}"><w:name w:val="${nom}"/>` +
    `${base ? `<w:basedOn w:val="${base}"/>` : ""}${suite && `<w:next w:val="${suite}"/>`}${options}` +
    `${pPr && `<w:pPr>${pPr}</w:pPr>`}${rPr && `<w:rPr>${rPr}</w:rPr>`}</w:style>`;
  const titre = (niveau: 1 | 2 | 3) => {
    const t = page.titres[niveau - 1];
    const numPr =
      niveau === 1
        ? ""
        : `<w:numPr><w:ilvl w:val="${niveau - 1}"/><w:numId w:val="${NUMEROTATION}"/></w:numPr>`;
    return paragrapheStyle(
      `Titre${niveau}`,
      `heading ${niveau}`,
      "Normal",
      `<w:keepNext/><w:keepLines/>${numPr}<w:spacing w:before="${[240, 240, 180][niveau - 1]}" w:after="120" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:firstLine="0"/><w:jc w:val="left"/><w:outlineLvl w:val="${niveau - 1}"/>`,
      `${polices(t.police)}<w:b/><w:bCs/>${taille(t.taille)}`,
      "Normal"
    );
  };
  const sommaire = (niveau: number) =>
    paragrapheStyle(
      `TM${niveau}`,
      `toc ${niveau}`,
      "Normal",
      `<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${largeurTexte}"/></w:tabs><w:spacing w:after="60" w:line="240" w:lineRule="auto"/><w:ind w:left="${(niveau - 1) * 240}" w:firstLine="0"/><w:jc w:val="left"/>`,
      "",
      "Normal",
      '<w:uiPriority w:val="39"/><w:unhideWhenUsed/>'
    );
  return (
    `${ENTETE_XML}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>${polices(page.police)}${taille(page.taille)}<w:lang w:val="fr-FR" w:eastAsia="fr-FR" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults>` +
    paragrapheStyle(
      "Normal",
      "Normal",
      null,
      `<w:spacing w:after="${page.apres * 20}" w:line="${Math.round(page.interligne * 240)}" w:lineRule="auto"/><w:ind w:firstLine="${page.retrait}"/><w:jc w:val="${page.justifie ? "both" : "left"}"/>`
    ) +
    titre(1) +
    titre(2) +
    titre(3) +
    paragrapheStyle("Titre1horssommaire", "Titre 1 hors sommaire", "Titre1", "", "", "Normal") +
    // numId 0 : retire la numérotation héritée de « Titre 2 ».
    paragrapheStyle(
      "Titre2sansnumero",
      "Titre 2 sans numéro",
      "Titre2",
      '<w:numPr><w:numId w:val="0"/></w:numPr>',
      "",
      "Normal"
    ) +
    paragrapheStyle(
      "Pagedegarde",
      "Page de garde",
      "Normal",
      '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/>'
    ) +
    paragrapheStyle("Sansretrait", "Sans retrait", "Normal", '<w:ind w:firstLine="0"/>') +
    paragrapheStyle(
      "Citationlongue",
      "Citation longue",
      "Normal",
      `<w:spacing w:line="240" w:lineRule="auto"/><w:ind w:left="${twips(1)}" w:right="${twips(1)}" w:firstLine="0"/>`,
      "",
      "Normal"
    ) +
    paragrapheStyle(
      "Lgende",
      "caption",
      "Normal",
      '<w:spacing w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/><w:jc w:val="center"/>',
      "<w:i/><w:iCs/>",
      "Normal"
    ) +
    sommaire(1) +
    sommaire(2) +
    sommaire(3) +
    paragrapheStyle(
      "Numerodepage",
      "Numéro de page",
      "Normal",
      '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/><w:jc w:val="center"/>'
    ) +
    '<w:style w:type="character" w:customStyle="1" w:styleId="Consigne"><w:name w:val="Consigne"/><w:qFormat/><w:rPr><w:color w:val="5F6B7A"/></w:rPr></w:style>' +
    "</w:styles>"
  );
}

/** « Chapitre 1 : », « 1.1. », « 1.1.1. » ; ou « Chapitre I : », « A. », « 1. ». */
function numberingXml(page: MiseEnPage, premierChapitre: number): string {
  const niveaux = page.romain
    ? [
        ["upperRoman", "Chapitre %1 :"],
        ["upperLetter", "%2."],
        ["decimal", "%3."],
      ]
    : [
        ["decimal", "Chapitre %1 :"],
        ["decimal", "%1.%2."],
        ["decimal", "%1.%2.%3."],
      ];
  const lvl = niveaux.map(
    ([format, texte], i) =>
      `<w:lvl w:ilvl="${i}"><w:start w:val="${i === 0 ? premierChapitre : 1}"/><w:numFmt w:val="${format}"/>${i > 0 ? `<w:pStyle w:val="Titre${i + 1}"/>` : ""}<w:suff w:val="space"/><w:lvlText w:val="${texte}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="0" w:firstLine="0"/></w:pPr></w:lvl>`
  );
  return `${ENTETE_XML}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="multilevel"/>${lvl.join("")}</w:abstractNum><w:num w:numId="${NUMEROTATION}"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
}

const NUMERO_DE_PAGE =
  '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>2</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>';

export interface DemandeDocument {
  profil: ProfilPedagogique;
  plan: PlanDocument;
  garde: PageGarde;
  // Images et décorations choisies par l'étudiant.
  decor?: DecorGarde;
  identite: IdentiteMemoire;
}

const imagesDe = ({ plan, garde, decor = DECOR_VIDE }: DemandeDocument): ImagePlacee[] =>
  plan.pageDeGarde
    ? rangeeImages(decor, modeleDe(garde)).flatMap(({ image }) => (image ? [image] : []))
    : [];

/** Fichiers XML de l'archive .docx, par chemin. */
export function fichiersDocx(demande: DemandeDocument) {
  const { profil, plan, garde, decor = DECOR_VIDE, identite } = demande;
  const images = imagesDe(demande);
  identifiant = 0;
  const page = miseEnPageDuProfil(profil);
  const premier = plan.blocs.find((b) => b.type === "titre" && b.chapitre);
  const premierChapitre = (premier?.type === "titre" && premier.chapitre) || 1;
  const lieu = page.numeroEnHaut ? "header" : "footer";
  const balise = page.numeroEnHaut ? "hdr" : "ftr";
  const bandeau = (contenu: string) =>
    `${ENTETE_XML}<w:${balise} ${W}>${paragraphe(contenu, style("Numerodepage"))}</w:${balise}>`;
  const type = (partie: string, suffixe: string) =>
    `<Override PartName="${partie}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${suffixe}+xml"/>`;
  const relation = (id: string, nom: string, cible: string) =>
    `<Relationship Id="${id}" Type="${RELATIONS}/${nom}" Target="${cible}"/>`;
  const relations = (contenu: string) =>
    `${ENTETE_XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${contenu}</Relationships>`;
  const maintenant = `${new Date().toISOString().slice(0, 19)}Z`;
  return {
    "[Content_Types].xml":
      `${ENTETE_XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
      [...new Set(images.map(extensionImage))]
        .map((ext) => `<Default Extension="${ext}" ContentType="image/${ext}"/>`)
        .join("") +
      type("/word/document.xml", "document.main") +
      type("/word/styles.xml", "styles") +
      type("/word/numbering.xml", "numbering") +
      type("/word/settings.xml", "settings") +
      type(`/word/${lieu}1.xml`, lieu) +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>',
    "_rels/.rels": relations(
      relation("rId1", "officeDocument", "word/document.xml") +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
    ),
    "docProps/core.xml": `${ENTETE_XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${echapper(identite.theme)}</dc:title><dc:creator>${echapper(identite.auteur)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${maintenant}</dcterms:created></cp:coreProperties>`,
    "word/_rels/document.xml.rels": relations(
      relation("rIdStyles", "styles", "styles.xml") +
        relation("rIdListes", "numbering", "numbering.xml") +
        relation("rIdReglages", "settings", "settings.xml") +
        relation("rIdNumero", lieu, `${lieu}1.xml`) +
        images.map((i) => relation(relationImage(i), "image", cheminImage(i))).join("")
    ),
    "word/document.xml": documentXml(
      plan,
      plan.pageDeGarde ? pageDeGardeXml(garde, decor, identite, page) : "",
      decor,
      page
    ),
    "word/styles.xml": stylesXml(page),
    "word/numbering.xml": numberingXml(page, premierChapitre),
    // Mode de compatibilité 15 : sans lui, Word ouvre le fichier comme un document de 2007.
    "word/settings.xml": `${ENTETE_XML}<w:settings ${W}><w:defaultTabStop w:val="708"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
    [`word/${lieu}1.xml`]: bandeau(NUMERO_DE_PAGE),
  };
}

export async function creerDocx(demande: DemandeDocument): Promise<Blob> {
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  for (const [chemin, contenu] of Object.entries(fichiersDocx(demande)))
    zip.file(chemin, contenu, { createFolders: false });
  for (const image of imagesDe(demande))
    zip.file(`word/${cheminImage(image)}`, image.donnees.split(",")[1], {
      base64: true,
      createFolders: false,
    });
  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

/** « Chapitre 1 : État de l'art » donne « chapitre-1-etat-de-l-art.docx ». */
export function nomDeFichier(titre: string): string {
  const base = titre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 60)
    .replace(/^-|-$/g, "");
  return `${base || "document"}.docx`;
}
