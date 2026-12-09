import { describe, expect, it } from "vitest";

import { ecrireXlsx, genererModeleImport, indexColonne, lireXlsx } from "./xlsx";

describe("xlsx", () => {
  it("convertit les références de colonnes", () => {
    expect(indexColonne("A1")).toBe(0);
    expect(indexColonne("Z9")).toBe(25);
    expect(indexColonne("AB12")).toBe(27);
  });

  it("relit ce qu'il écrit (aller-retour), caractères spéciaux compris", async () => {
    const blob = await ecrireXlsx([
      {
        nom: "Étudiants",
        lignes: [
          ["Classe", "Nom"],
          ["L3 <A&B>", "N'Diaye « Él »"],
        ],
      },
    ]);
    const lignes = await lireXlsx(await blob.arrayBuffer());
    expect(lignes).toEqual([
      ["Classe", "Nom"],
      ["L3 <A&B>", "N'Diaye « Él »"],
    ]);
  });

  it("le modèle d'import contient les en-têtes attendus sur la première feuille", async () => {
    const lignes = await lireXlsx(await (await genererModeleImport()).arrayBuffer());
    expect(lignes[0]).toEqual(["Classe", "Nom", "Prénom", "E-mail"]);
  });

  it("lit les chaînes partagées et les cellules éparses produites par Excel", async () => {
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    zip.file(
      "xl/workbook.xml",
      `<workbook xmlns="${main}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="F" sheetId="1" r:id="rId1"/></sheets></workbook>`
    );
    zip.file(
      "xl/_rels/workbook.xml.rels",
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`
    );
    zip.file(
      "xl/sharedStrings.xml",
      `<sst xmlns="${main}"><si><t>Classe</t></si><si><r><t>Pré</t></r><r><t>nom</t></r></si></sst>`
    );
    zip.file(
      "xl/worksheets/sheet1.xml",
      `<worksheet xmlns="${main}"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="3"><c r="B3"><v>42</v></c></row></sheetData></worksheet>`
    );
    const lignes = await lireXlsx(await zip.generateAsync({ type: "arraybuffer" }));
    expect(lignes).toEqual([["Classe", "", "Prénom"], [], ["", "42"]]);
  });

  it("refuse un fichier qui n'est pas un classeur", async () => {
    await expect(
      lireXlsx(new TextEncoder().encode("bonjour").buffer as ArrayBuffer)
    ).rejects.toThrow("Excel");
  });
});
