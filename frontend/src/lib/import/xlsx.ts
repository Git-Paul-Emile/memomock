/**
 * Lecture et écriture minimales de fichiers Excel (.xlsx) dans le navigateur.
 *
 * Un .xlsx est une archive ZIP de fichiers XML (format Office Open XML). Le projet embarque déjà
 * JSZip : on lit la première feuille et on génère le modèle d'import sans dépendance
 * supplémentaire. Choix délibéré : le paquet npm `xlsx` (SheetJS) n'est plus mis à jour sur le
 * registre npm et sa dernière version publiée y comporte des vulnérabilités connues.
 *
 * Limites assumées : seules les valeurs des cellules de la première feuille sont lues (pas les
 * formules ni les formats de date), ce qui suffit pour une liste d'étudiants.
 */

const NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const NS_PKG_REL = "http://schemas.openxmlformats.org/package/2006/relationships";

export class LectureExcelError extends Error {}

function parserXml(texte: string): Document {
  const doc = new DOMParser().parseFromString(texte, "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) {
    throw new LectureExcelError("Le fichier Excel est endommagé ou illisible.");
  }
  return doc;
}

/** Index de colonne (0 = A) à partir d'une référence de cellule comme « AB12 ». */
export function indexColonne(reference: string): number {
  const lettres = /^[A-Z]+/i.exec(reference)?.[0].toUpperCase() ?? "";
  let index = 0;
  for (const lettre of lettres) index = index * 26 + (lettre.charCodeAt(0) - 64);
  return index - 1;
}

function texteDe(element: Element): string {
  return Array.from(element.getElementsByTagNameNS(NS_MAIN, "t"))
    .map((t) => t.textContent ?? "")
    .join("");
}

/** Lit la première feuille d'un classeur .xlsx et renvoie ses lignes (cellules en texte). */
export async function lireXlsx(donnees: ArrayBuffer): Promise<string[][]> {
  const JSZip = (await import("jszip")).default;
  let zip: Awaited<ReturnType<typeof JSZip.loadAsync>>;
  try {
    zip = await JSZip.loadAsync(donnees);
  } catch {
    throw new LectureExcelError("Ce fichier n'est pas un classeur Excel (.xlsx) valide.");
  }
  const lire = async (chemin: string) => zip.file(chemin)?.async("text") ?? null;

  const workbookXml = await lire("xl/workbook.xml");
  if (!workbookXml)
    throw new LectureExcelError("Ce fichier n'est pas un classeur Excel (.xlsx) valide.");
  const premiereFeuille = parserXml(workbookXml).getElementsByTagNameNS(NS_MAIN, "sheet")[0];
  const relId =
    premiereFeuille?.getAttributeNS(NS_REL, "id") ?? premiereFeuille?.getAttribute("r:id");
  if (!relId) throw new LectureExcelError("Le classeur ne contient aucune feuille.");

  const relsXml = await lire("xl/_rels/workbook.xml.rels");
  const relation = relsXml
    ? Array.from(parserXml(relsXml).getElementsByTagNameNS(NS_PKG_REL, "Relationship")).find(
        (r) => r.getAttribute("Id") === relId
      )
    : undefined;
  const cible = relation?.getAttribute("Target") ?? "worksheets/sheet1.xml";
  const cheminFeuille = cible.startsWith("/") ? cible.slice(1) : `xl/${cible}`;

  const feuilleXml = await lire(cheminFeuille);
  if (!feuilleXml) throw new LectureExcelError("La première feuille du classeur est introuvable.");

  const partagesXml = await lire("xl/sharedStrings.xml");
  const chainesPartagees = partagesXml
    ? Array.from(parserXml(partagesXml).getElementsByTagNameNS(NS_MAIN, "si")).map(texteDe)
    : [];

  const lignes: string[][] = [];
  for (const ligne of Array.from(parserXml(feuilleXml).getElementsByTagNameNS(NS_MAIN, "row"))) {
    const cellules: string[] = [];
    let position = 0;
    for (const cellule of Array.from(ligne.getElementsByTagNameNS(NS_MAIN, "c"))) {
      const reference = cellule.getAttribute("r");
      const colonne = reference ? indexColonne(reference) : position;
      const type = cellule.getAttribute("t");
      const v = cellule.getElementsByTagNameNS(NS_MAIN, "v")[0]?.textContent ?? "";
      let valeur: string;
      if (type === "s") valeur = chainesPartagees[Number(v)] ?? "";
      else if (type === "inlineStr") valeur = texteDe(cellule);
      else if (type === "b") valeur = v === "1" ? "VRAI" : "FAUX";
      else valeur = v;
      while (cellules.length < colonne) cellules.push("");
      cellules[colonne] = valeur.trim();
      position = colonne + 1;
    }
    const numero = Number(ligne.getAttribute("r"));
    // Les lignes vides intermédiaires sont conservées pour que les numéros de ligne affichés
    // à l'encadreur correspondent à ceux d'Excel.
    if (Number.isInteger(numero) && numero > 0) {
      while (lignes.length < numero - 1) lignes.push([]);
    }
    lignes.push(cellules);
  }
  return lignes;
}

function echapperXml(texte: string): string {
  return texte
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function lettreColonne(index: number): string {
  let lettres = "";
  let n = index + 1;
  while (n > 0) {
    const reste = (n - 1) % 26;
    lettres = String.fromCharCode(65 + reste) + lettres;
    n = Math.floor((n - 1) / 26);
  }
  return lettres;
}

function feuilleXml(lignes: string[][], enTeteEnGras: boolean): string {
  const rows = lignes
    .map((cellules, i) => {
      const style = enTeteEnGras && i === 0 ? ' s="1"' : "";
      const cs = cellules
        .map(
          (valeur, j) =>
            `<c r="${lettreColonne(j)}${i + 1}" t="inlineStr"${style}><is><t xml:space="preserve">${echapperXml(valeur)}</t></is></c>`
        )
        .join("");
      return `<row r="${i + 1}">${cs}</row>`;
    })
    .join("");
  const largeurs = '<cols><col min="1" max="4" width="28" customWidth="1"/></cols>';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${NS_MAIN}">${largeurs}<sheetData>${rows}</sheetData></worksheet>`;
}

/** Génère un classeur .xlsx (une feuille par entrée de `feuilles`). */
export async function ecrireXlsx(feuilles: { nom: string; lignes: string[][] }[]): Promise<Blob> {
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  const sheetsCt = feuilles
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join("");
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheetsCt}</Types>`
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS_PKG_REL}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
  );
  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${NS_MAIN}" xmlns:r="${NS_REL}"><sheets>${feuilles
      .map((f, i) => `<sheet name="${echapperXml(f.nom)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join("")}</sheets></workbook>`
  );
  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS_PKG_REL}">${feuilles
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      )
      .join(
        ""
      )}<Relationship Id="rId${feuilles.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
  );
  zip.file(
    "xl/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${NS_MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
  );
  feuilles.forEach((f, i) =>
    zip.file(`xl/worksheets/sheet${i + 1}.xml`, feuilleXml(f.lignes, true))
  );
  return zip.generateAsync({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export const EN_TETES_MODELE = ["Classe", "Nom", "Prénom", "E-mail"] as const;

/** Modèle d'import fourni par la plateforme : feuille « Étudiants » + feuille de consignes. */
export function genererModeleImport(): Promise<Blob> {
  return ecrireXlsx([
    { nom: "Étudiants", lignes: [[...EN_TETES_MODELE]] },
    {
      nom: "Consignes",
      lignes: [
        ["Consignes de remplissage"],
        ["Une ligne correspond à un étudiant, à partir de la ligne 2 de la feuille « Étudiants »."],
        ["Les quatre colonnes sont obligatoires : Classe, Nom, Prénom, E-mail."],
        ["Plusieurs classes peuvent figurer dans le même fichier (colonne Classe)."],
        ["Un étudiant ne peut appartenir qu'à une seule classe."],
        [
          "Pour ajouter des étudiants plus tard, réimportez le fichier : seuls les nouveaux sont ajoutés.",
        ],
      ],
    },
  ]);
}
