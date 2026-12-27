/**
 * Extraction du contenu d'un fichier Word (.docx) déposé, dans le navigateur : texte (titres
 * préfixés par « ## ») et mise en forme, lue dans les styles du document.
 *
 * Seul le .docx est accepté : un PDF ne conserve ni les styles, ni les niveaux de titre.
 */

import { suivreOperation } from "@/lib/activite";
import type { MiseEnForme } from "@/types";

import { analyserDocx } from "./docx";

/** Environ 500 pages. Au-delà, le dépôt est refusé : le texte n'est jamais coupé en silence. */
export const TEXTE_MAX_CARACTERES = 1_500_000;
const TEXTE_MIN_CARACTERES = 50;

export const MESSAGE_FORMAT =
  "Déposez votre fichier Word (.docx). Depuis Google Docs ou LibreOffice, exportez-le en .docx.";

export class ExtractionError extends Error {}

export interface ContenuExtrait {
  texte: string;
  miseEnForme: MiseEnForme;
}

export const aExtensionDocx = (nom: string) => nom.toLowerCase().endsWith(".docx");

/**
 * Un .docx est une archive ZIP (signature « PK »). Écarte un fichier renommé, ou protégé par un mot
 * de passe (Word l'enregistre alors dans un autre format).
 */
export async function aSignatureDocx(fichier: Blob): Promise<boolean> {
  const [a, b] = new Uint8Array(await fichier.slice(0, 2).arrayBuffer());
  return a === 0x50 && b === 0x4b;
}

export function extraireContenu(fichier: File): Promise<ContenuExtrait> {
  return suivreOperation(lire(fichier), "Lecture du fichier…");
}

/** Espaces normalisés et longueur contrôlée. */
export function preparerTexte(brut: string): string {
  const texte = brut
    .replace(/[ ]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (texte.length < TEXTE_MIN_CARACTERES)
    throw new ExtractionError("Le fichier ne contient presque pas de texte.");
  if (texte.length > TEXTE_MAX_CARACTERES)
    throw new ExtractionError(
      "Le document est trop long pour être analysé en une fois (plus de 500 pages environ). Déposez-le partie par partie."
    );
  return texte;
}

async function lire(fichier: File): Promise<ContenuExtrait> {
  if (!aExtensionDocx(fichier.name)) throw new ExtractionError(MESSAGE_FORMAT);
  const { texte, miseEnForme } = await ouvrir(fichier);
  return { texte: preparerTexte(texte), miseEnForme };
}

async function ouvrir(fichier: File): Promise<ContenuExtrait> {
  const JSZip = (await import("jszip")).default;
  try {
    const zip = await JSZip.loadAsync(await fichier.arrayBuffer());
    const lireXml = (chemin: string) => zip.file(chemin)?.async("text") ?? Promise.resolve(null);
    const documentXml = await lireXml("word/document.xml");
    if (!documentXml) throw new ExtractionError("Ce fichier ne semble pas être un .docx valide.");
    const lireTous = (motif: RegExp) =>
      Promise.all(
        Object.keys(zip.files)
          .filter((nom) => motif.test(nom))
          .map((nom) => zip.file(nom)!.async("text"))
      );
    const [enTetesXml, piedsXml] = await Promise.all([
      lireTous(/^word\/header\d*\.xml$/),
      lireTous(/^word\/footer\d*\.xml$/),
    ]);
    return analyserDocx({
      documentXml,
      stylesXml: await lireXml("word/styles.xml"),
      themeXml: await lireXml("word/theme/theme1.xml"),
      appXml: await lireXml("docProps/app.xml"),
      numberingXml: await lireXml("word/numbering.xml"),
      enTetesXml,
      piedsXml,
    });
  } catch (err) {
    if (err instanceof ExtractionError) throw err;
    throw new ExtractionError("Impossible de lire ce fichier .docx.");
  }
}
