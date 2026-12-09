import { describe, expect, it } from "vitest";

import { analyserImport } from "./validation";

const contexte = {
  classesExistantes: [{ id: "c1", nom: "Master 2 Info" }],
  etudiantsExistants: [
    { email: "deja@ex.org", classeId: "c1" },
    { email: "ailleurs@ex.org", classeId: "c9" },
  ],
};

describe("analyserImport", () => {
  it("reconnaît les en-têtes malgré accents, casse et synonymes", () => {
    const r = analyserImport(
      [
        ["CLASSE", "Nom", "Prénoms", "Courriel"],
        ["L3", "Diop", "Ali", "ali@ex.org"],
      ],
      contexte
    );
    expect(r.colonnesManquantes).toEqual([]);
    expect(r.lignes[0]).toMatchObject({ statut: "valide", prenom: "Ali", numero: 2 });
    expect(r.nouvellesClasses).toEqual(["L3"]);
  });

  it("signale les colonnes manquantes", () => {
    expect(analyserImport([["Nom", "Prénom"]], contexte).colonnesManquantes).toEqual([
      "Classe",
      "E-mail",
    ]);
  });

  it("détecte lignes incomplètes, e-mails invalides, doublons, déjà inscrits et autre classe", () => {
    const r = analyserImport(
      [
        ["Classe", "Nom", "Prénom", "E-mail"],
        ["Master 2 Info", "Sow", "", "sow@ex.org"],
        ["Master 2 Info", "Ba", "Awa", "pas-un-email"],
        ["Master 2 Info", "Fall", "Moussa", "Moussa@Ex.org"],
        ["Master 2 Info", "Fall", "Moussa", "moussa@ex.org"],
        ["master 2  info", "Ndiaye", "Fatou", "deja@ex.org"],
        ["Master 2 Info", "Kane", "Ibou", "ailleurs@ex.org"],
        [],
        ["Master 2 Info", "Gueye", "Binta", "binta@ex.org"],
      ],
      contexte
    );
    expect(r.lignes.map((l) => l.statut)).toEqual([
      "incomplete",
      "email_invalide",
      "valide",
      "doublon_fichier",
      "deja_inscrit",
      "autre_classe",
      "valide",
    ]);
    expect(r.lignes[3].detail).toContain("ligne 4");
    expect(r.lignes.at(-1)?.numero).toBe(9); // les lignes vides n'altèrent pas la numérotation
    expect(r.compteurs.valide).toBe(2);
    expect(r.nouvellesClasses).toEqual([]);
  });
});
