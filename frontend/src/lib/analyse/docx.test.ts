import { describe, expect, it } from "vitest";

import { analyserDocx } from "./docx";

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const corps =
  "Ce paragraphe de corps de texte est suffisamment long pour être compté dans les statistiques de mise en forme.";

const STYLES = `<w:styles ${NS}>
  <w:docDefaults>
    <w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi"/><w:sz w:val="22"/></w:rPr></w:rPrDefault>
    <w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/>
    <w:pPr><w:jc w:val="both"/><w:ind w:firstLine="709"/><w:spacing w:after="120" w:line="360" w:lineRule="auto"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="24"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Titre1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="TM1"><w:name w:val="toc 1"/><w:basedOn w:val="Normal"/></w:style>
</w:styles>`;

const THEME = `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:themeElements><a:fontScheme><a:majorFont><a:latin typeface="Calibri Light"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>`;

const p = (texte: string, pPr = "", rPr = "") =>
  `<w:p><w:pPr>${pPr}</w:pPr><w:r><w:rPr>${rPr}</w:rPr><w:t>${texte}</w:t></w:r></w:p>`;

function document(contenu: string, sectPr: string) {
  return `<w:document ${NS}><w:body>${contenu}${sectPr}</w:body></w:document>`;
}

const SECT_A4 = `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1418" w:bottom="1418" w:left="1418" w:gutter="567"/></w:sectPr>`;

describe("analyserDocx", () => {
  it("résout la cascade de styles et mesure la mise en forme", () => {
    const { texte, miseEnForme } = analyserDocx({
      documentXml: document(
        p("Introduction générale", '<w:pStyle w:val="Titre1"/>') +
          p("Introduction générale\t1", '<w:pStyle w:val="TM1"/>') +
          p(corps) +
          p(corps) +
          p(corps, '<w:jc w:val="left"/>'),
        SECT_A4
      ),
      stylesXml: STYLES,
      themeXml: THEME,
      appXml: "<Properties><Pages>72</Pages></Properties>",
      piedsXml: ['<w:ftr><w:fldSimple w:instr=" PAGE   \\* MERGEFORMAT "/></w:ftr>'],
    });
    expect(texte.split("\n")[0]).toBe("## Introduction générale");
    expect(texte).toContain("Introduction générale\t1"); // ligne de sommaire conservée, non titrée
    expect(miseEnForme).toMatchObject({
      format: "docx",
      pages: 72,
      largeurPageMm: 210,
      hauteurPageMm: 297,
      margesCm: { haut: 2.5, bas: 2.5, gauche: 2.5, droite: 2.5, reliure: 1 },
      police: { nom: "Times New Roman", tailleDominantePt: 12 },
      interligneDominant: 1.5,
      partJustifiee: 0.67,
      partRetraitPremiereLigne: 1,
      espacementApresDominantPt: 6,
      numerotationPages: true,
      positionNumerotation: "pied",
      retraitDominantCm: 1.25,
      partTitresStyles: 1,
    });
  });

  it("mesure la police des titres par niveau", () => {
    const styles = STYLES.replace(
      "</w:styles>",
      `<w:style w:type="paragraph" w:styleId="Titre2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:rPr><w:rFonts w:asciiTheme="majorHAnsi"/><w:sz w:val="28"/></w:rPr></w:style></w:styles>`
    );
    const { miseEnForme } = analyserDocx({
      documentXml: document(
        p("Chapitre 1", '<w:pStyle w:val="Titre1"/>', '<w:sz w:val="32"/>') +
          p("Section A", '<w:pStyle w:val="Titre2"/>') +
          p("Section B", '<w:pStyle w:val="Titre2"/>') +
          p(corps),
        SECT_A4
      ),
      stylesXml: styles,
      themeXml: THEME,
    });
    expect(miseEnForme.titres).toEqual([
      {
        niveau: 1,
        police: "Times New Roman",
        taillePt: 16,
        nombre: 1,
        exemple: "Chapitre 1",
      },
      { niveau: 2, police: "Calibri Light", taillePt: 14, nombre: 2, exemple: "Section A" },
    ]);
  });

  it("utilise la police du thème et les valeurs par défaut sans style Normal", () => {
    const { miseEnForme } = analyserDocx({
      documentXml: document(p(corps) + p(corps), "<w:sectPr/>"),
      stylesXml: `<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>`,
      themeXml: THEME,
    });
    expect(miseEnForme.police).toEqual({ nom: "Calibri", tailleDominantePt: 11 });
    expect(miseEnForme.interligneDominant).toBe(1.15);
    expect(miseEnForme.numerotationPages).toBe(false);
    expect(miseEnForme.partRetraitPremiereLigne).toBe(0);
  });

  it("repère un titre mis en forme à la main (gras, grande taille) sans style de titre", () => {
    const { texte, miseEnForme } = analyserDocx({
      documentXml: document(
        p("Chapitre 1 : Contexte", "", '<w:b/><w:sz w:val="32"/>') + p(corps),
        "<w:sectPr/>"
      ),
    });
    expect(texte.startsWith("## Chapitre 1 : Contexte")).toBe(true);
    expect(miseEnForme.partTitresStyles).toBe(0);
  });
});
