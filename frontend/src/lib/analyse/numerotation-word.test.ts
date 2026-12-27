import { describe, expect, it } from "vitest";

import { analyserDocx } from "./docx";
import { formaterNumero } from "./numerotation-word";

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

const niveau = (i: number, format: string, modele: string, style = "", debut = 1) =>
  `<w:lvl w:ilvl="${i}"><w:start w:val="${debut}"/><w:numFmt w:val="${format}"/>${style && `<w:pStyle w:val="${style}"/>`}<w:lvlText w:val="${modele}"/></w:lvl>`;

const numerotation = (niveaux: string) => `<w:numbering ${NS}>
  <w:abstractNum w:abstractNumId="5">${niveaux}</w:abstractNum>
  <w:num w:numId="7"><w:abstractNumId w:val="5"/></w:num>
  <w:num w:numId="8"><w:abstractNumId w:val="5"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>
</w:numbering>`;

const STYLES = `<w:styles ${NS}>${[1, 2, 3]
  .map(
    (n) =>
      `<w:style w:type="paragraph" w:styleId="Titre${n}"><w:name w:val="heading ${n}"/><w:pPr><w:numPr><w:numId w:val="7"/></w:numPr></w:pPr></w:style>`
  )
  .join("")}</w:styles>`;

/** Titre du niveau donné ; `numId` remplace la liste du style (0 = numérotation retirée). */
const titre = (n: number, texte: string, numId?: number) =>
  `<w:p><w:pPr><w:pStyle w:val="Titre${n}"/>${numId === undefined ? "" : `<w:numPr><w:ilvl w:val="${n - 1}"/><w:numId w:val="${numId}"/></w:numPr>`}</w:pPr><w:r><w:t>${texte}</w:t></w:r></w:p>`;

const lire = (paragraphes: string[], numberingXml: string | null) =>
  analyserDocx({
    documentXml: `<w:document ${NS}><w:body>${paragraphes.join("")}</w:body></w:document>`,
    stylesXml: STYLES,
    numberingXml,
  });
const titres = (paragraphes: string[], numberingXml: string | null) =>
  lire(paragraphes, numberingXml)
    .texte.split("\n")
    .map((l) => l.replace("## ", ""));

const CHAPITRES = numerotation(
  niveau(0, "decimal", "Chapitre %1 :", "Titre1") +
    niveau(1, "decimal", "%1.%2", "Titre2") +
    niveau(2, "decimal", "%1.%2.%3", "Titre3")
);

// Résultats attendus relevés dans LibreOffice sur des fichiers équivalents.
describe("numérotation automatique de Word", () => {
  it("restitue les numéros affichés, niveau par niveau", () => {
    const paragraphes = [
      titre(1, "Introduction générale", 0),
      titre(1, "État de l'art"),
      titre(2, "Outils"),
      titre(3, "Suivi"),
      titre(3, "Rédaction"),
      titre(2, "Limites"),
      titre(1, "Conception"),
      titre(2, "Besoins"),
      titre(3, "Acteurs"),
    ];
    expect(titres(paragraphes, CHAPITRES)).toEqual([
      "Introduction générale",
      "Chapitre 1 : État de l'art",
      "1.1 Outils",
      "1.1.1 Suivi",
      "1.1.2 Rédaction",
      "1.2 Limites",
      "Chapitre 2 : Conception",
      "2.1 Besoins",
      "2.1.1 Acteurs",
    ]);
    expect(lire(paragraphes, CHAPITRES).miseEnForme.plan?.slice(0, 3)).toEqual([
      { niveau: 1, titre: "Introduction générale" },
      { niveau: 1, titre: "Chapitre 1 : État de l'art" },
      { niveau: 2, titre: "1.1 Outils" },
    ]);
  });

  it("mélange romains et lettres, compte les titres vides et les niveaux sautés", () => {
    const xml = numerotation(
      niveau(0, "upperRoman", "%1", "Titre1") +
        niveau(1, "decimal", "%1.%2", "Titre2") +
        niveau(2, "lowerLetter", "%1.%2.%3", "Titre3")
    );
    const paragraphes = [titre(1, "Un"), titre(3, "saute"), titre(2, "b"), titre(1, "")];
    expect(titres([...paragraphes, titre(1, "Trois")], xml)).toEqual([
      "I Un",
      "I.1.a saute",
      "I.2 b",
      "III Trois",
    ]);
  });

  it("applique un redémarrage de liste", () => {
    const xml = numerotation(
      niveau(0, "decimal", "%1.", "Titre1") + niveau(1, "decimal", "%1.%2.", "Titre2")
    );
    const paragraphes = [
      titre(1, "Un"),
      titre(1, "Deux"),
      titre(1, "Repart", 8),
      titre(2, "b"),
      titre(1, "Suite"),
    ];
    expect(titres(paragraphes, xml)).toEqual([
      "1. Un",
      "2. Deux",
      "1. Repart",
      "1.1. b",
      "2. Suite",
    ]);
  });

  it("n'ajoute rien pour une puce ou sans définition de liste", () => {
    expect(titres([titre(1, "Un")], numerotation(niveau(0, "bullet", "•", "Titre1")))).toEqual([
      "Un",
    ]);
    expect(titres([titre(1, "Un")], null)).toEqual(["Un"]);
  });

  it("formate les nombres comme Word", () => {
    expect([4, 9, 14, 40].map((n) => formaterNumero(n, "upperRoman"))).toEqual([
      "IV",
      "IX",
      "XIV",
      "XL",
    ]);
    expect([1, 26, 27, 53].map((n) => formaterNumero(n, "upperLetter"))).toEqual([
      "A",
      "Z",
      "AA",
      "AAA",
    ]);
  });
});
