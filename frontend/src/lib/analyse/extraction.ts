/**
 * Extraction du contenu d'un fichier déposé (.docx ou .pdf), dans le navigateur.
 *
 * Renvoie le texte (titres .docx préfixés par « ## ») et la mise en forme. Pour un .docx, elle
 * est lue dans les styles du document (valeurs exactes) ; pour un PDF, qui ne conserve pas les
 * styles, elle est mesurée à partir de la position du texte (estimations, voir pdf-mesures.ts).
 */

import { suivreOperation } from "@/lib/activite";
import type { FormatFichier, MiseEnForme } from "@/types";

import { analyserDocx } from "./docx";
import { mesurerPdf, type LignePdf, type PagePdf } from "./pdf-mesures";

export const TEXTE_MAX_CARACTERES = 400_000;
const NB_PAGES_MAX_PDF = 500;
// Le nom réel des polices n'est disponible qu'après lecture des opérations de dessin de la page,
// plus coûteuse : on l'obtient sur un échantillon de pages, suffisant pour la police dominante.
const NB_PAGES_POLICES_PDF = 12;
const POINTS_PAR_MM = 72 / 25.4;

export class ExtractionError extends Error {}

export interface ContenuExtrait {
  format: FormatFichier;
  texte: string;
  miseEnForme: MiseEnForme;
}

let workerPdfConfigure = false;

async function chargerPdfjs() {
  const pdfjsLib = await import("pdfjs-dist");
  if (!workerPdfConfigure) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url
    ).toString();
    workerPdfConfigure = true;
  }
  return pdfjsLib;
}

async function extraireDocx(fichier: File): Promise<ContenuExtrait> {
  const JSZip = (await import("jszip")).default;
  try {
    const zip = await JSZip.loadAsync(await fichier.arrayBuffer());
    const lire = (chemin: string) => zip.file(chemin)?.async("text") ?? Promise.resolve(null);
    const documentXml = await lire("word/document.xml");
    if (!documentXml) throw new ExtractionError("Ce fichier ne semble pas être un .docx valide.");
    const lireTous = (motif: RegExp) =>
      Promise.all(
        Object.keys(zip.files)
          .filter((nom) => motif.test(nom))
          .map((nom) => zip.file(nom)!.async("text"))
      );
    const [enTetes, pieds] = await Promise.all([
      lireTous(/^word\/header\d*\.xml$/),
      lireTous(/^word\/footer\d*\.xml$/),
    ]);
    const { texte, miseEnForme } = analyserDocx({
      documentXml,
      stylesXml: await lire("word/styles.xml"),
      themeXml: await lire("word/theme/theme1.xml"),
      appXml: await lire("docProps/app.xml"),
      enTetesXml: enTetes,
      piedsXml: pieds,
    });
    return { format: "docx", texte, miseEnForme };
  } catch (err) {
    if (err instanceof ExtractionError) throw err;
    throw new ExtractionError("Impossible de lire ce fichier .docx.");
  }
}

/** Une page « numérotée » se termine (ou commence) par une ligne ne contenant qu'un nombre. */
function pageNumerotee(lignes: string[]): boolean {
  const candidates = [lignes[0], lignes[lignes.length - 1]].filter(Boolean);
  return candidates.some((l) => /^(page\s*)?\d{1,3}(\s*\/\s*\d{1,3})?$/i.test(l.trim()));
}

async function extrairePdf(fichier: File): Promise<ContenuExtrait> {
  const pdfjsLib = await chargerPdfjs();
  let pdf;
  try {
    pdf = await pdfjsLib.getDocument({ data: await fichier.arrayBuffer() }).promise;
  } catch {
    throw new ExtractionError("Impossible de lire ce fichier PDF.");
  }
  const pages: string[] = [];
  const pagesPositionnees: PagePdf[] = [];
  let pagesNumerotees = 0;
  let largeurMm: number | null = null;
  let hauteurMm: number | null = null;
  const total = Math.min(pdf.numPages, NB_PAGES_MAX_PDF);
  for (let n = 1; n <= total; n++) {
    const page = await pdf.getPage(n);
    if (n === 1) {
      const vue = page.getViewport({ scale: 1 });
      largeurMm = Math.round(vue.width / POINTS_PAR_MM);
      hauteurMm = Math.round(vue.height / POINTS_PAR_MM);
    }
    const { items } = await page.getTextContent();
    const nomsPolices = new Map<string, string>();
    if (n <= NB_PAGES_POLICES_PDF) {
      try {
        await page.getOperatorList();
        for (const item of items) {
          if (!("fontName" in item) || nomsPolices.has(item.fontName)) continue;
          if (page.commonObjs.has(item.fontName)) {
            const police = page.commonObjs.get(item.fontName) as { name?: string } | null;
            if (police?.name) nomsPolices.set(item.fontName, police.name);
          }
        }
      } catch {
        // Polices illisibles : la mesure se fera sans le nom de police.
      }
    }
    let texte = "";
    const lignesPositionnees: LignePdf[] = [];
    for (const item of items) {
      if (!("str" in item)) continue;
      texte += item.str + (item.hasEOL ? "\n" : "");
      if (!item.str.trim()) continue;
      const [, , c, d, x, y] = item.transform as number[];
      const taille = Math.hypot(c, d);
      const police = nomsPolices.get(item.fontName) ?? null;
      // Regroupe les fragments de même ligne de base en une ligne.
      const ligne = lignesPositionnees.find((l) => Math.abs(l.y - y) < 2);
      if (ligne) {
        const fin = Math.max(ligne.x + ligne.largeur, x + item.width);
        ligne.x = Math.min(ligne.x, x);
        ligne.largeur = fin - ligne.x;
        ligne.texte += ` ${item.str}`;
        if (item.str.length > ligne.texte.length / 2) {
          ligne.taille = taille;
          ligne.police = police ?? ligne.police;
        }
      } else {
        lignesPositionnees.push({ x, y, largeur: item.width, taille, police, texte: item.str });
      }
    }
    const vue = page.getViewport({ scale: 1 });
    pagesPositionnees.push({ largeur: vue.width, hauteur: vue.height, lignes: lignesPositionnees });
    const lignes = texte
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (pageNumerotee(lignes)) pagesNumerotees += 1;
    pages.push(lignes.join("\n"));
  }
  if (pages.join("").trim().length === 0) {
    throw new ExtractionError(
      "Ce PDF ne contient pas de texte lisible (document scanné ?). Déposez la version .docx."
    );
  }
  return {
    format: "pdf",
    texte: pages.join("\n\n"),
    miseEnForme: {
      format: "pdf",
      pages: pdf.numPages,
      largeurPageMm: largeurMm,
      hauteurPageMm: hauteurMm,
      ...mesurerPdf(pagesPositionnees),
      // Au moins 60 % des pages (hors page de garde) portent un numéro.
      numerotationPages: total > 1 ? pagesNumerotees / (total - 1) >= 0.6 : null,
      partTitresStyles: null,
      estimee: true,
    },
  };
}

export function formatDuFichier(nom: string): FormatFichier | null {
  const n = nom.toLowerCase();
  if (n.endsWith(".docx")) return "docx";
  if (n.endsWith(".pdf")) return "pdf";
  return null;
}

/**
 * Vérifie la signature binaire du fichier : un .docx est une archive ZIP (« PK »), un PDF
 * commence par « %PDF ». Empêche qu'un fichier renommé passe le contrôle d'extension.
 */
export async function signatureValide(fichier: Blob, format: FormatFichier): Promise<boolean> {
  const octets = new Uint8Array(await fichier.slice(0, 5).arrayBuffer());
  if (format === "docx") return octets[0] === 0x50 && octets[1] === 0x4b;
  return String.fromCharCode(...octets.slice(0, 4)) === "%PDF";
}

export function extraireContenu(fichier: File): Promise<ContenuExtrait> {
  return suivreOperation(lire(fichier), "Lecture du fichier…");
}

async function lire(fichier: File): Promise<ContenuExtrait> {
  const format = formatDuFichier(fichier.name);
  if (!format) throw new ExtractionError("Seuls les fichiers .docx et .pdf sont acceptés.");
  const contenu = format === "docx" ? await extraireDocx(fichier) : await extrairePdf(fichier);
  const texte = contenu.texte
    .replace(/[ ]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, TEXTE_MAX_CARACTERES);
  if (texte.length < 50) throw new ExtractionError("Le fichier ne contient presque pas de texte.");
  return { ...contenu, texte };
}
