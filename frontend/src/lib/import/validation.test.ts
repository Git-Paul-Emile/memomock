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

describe("verifierEtudiant (ajout manuel)", async () => {
  const { verifierEtudiant } = await import("./service");
  const existants = new Map([
    ["deja@ex.org", "c1"],
    ["ailleurs@ex.org", "c9"],
  ]);
  const base = { prenom: "Léa", nom: "Camara", email: "lea@ex.org" };

  it("accepte un nouvel étudiant valide", () => {
    expect(verifierEtudiant(base, "c1", existants)).toBeNull();
  });

  it("applique les mêmes règles que l'import", () => {
    expect(verifierEtudiant({ ...base, prenom: " " }, "c1", existants)?.champ).toBe("prenom");
    expect(verifierEtudiant({ ...base, email: "pas-un-email" }, "c1", existants)?.champ).toBe(
      "email"
    );
    expect(verifierEtudiant({ ...base, email: "DEJA@ex.org" }, "c1", existants)?.message).toContain(
      "déjà inscrit dans cette classe"
    );
    expect(
      verifierEtudiant({ ...base, email: "ailleurs@ex.org" }, "c1", existants)?.message
    ).toContain("autre classe");
  });
});

describe("homonymes", async () => {
  const { verifierEtudiant } = await import("./service");

  it("accepte deux étudiants de même nom et prénom si leurs e-mails diffèrent", () => {
    const r = analyserImport(
      [
        ["Classe", "Nom", "Prénom", "E-mail"],
        ["L3", "Diop", "Fatou", "fatou.diop1@ex.org"],
        ["L3", "Diop", "Fatou", "fatou.diop2@ex.org"],
      ],
      { classesExistantes: [], etudiantsExistants: [] }
    );
    expect(r.lignes.map((l) => l.statut)).toEqual(["valide", "valide"]);
    const existants = new Map([["fatou.diop1@ex.org", "c1"]]);
    expect(
      verifierEtudiant(
        { prenom: "Fatou", nom: "Diop", email: "fatou.diop2@ex.org" },
        "c1",
        existants
      )
    ).toBeNull();
  });

  it("refuse le même e-mail, quels que soient le nom et la casse", () => {
    const r = analyserImport(
      [
        ["Classe", "Nom", "Prénom", "E-mail"],
        ["L3", "Diop", "Fatou", "fatou@ex.org"],
        ["L3", "Sarr", "Pape", "FATOU@ex.org"],
      ],
      { classesExistantes: [], etudiantsExistants: [] }
    );
    expect(r.lignes.map((l) => l.statut)).toEqual(["valide", "doublon_fichier"]);
  });

  it("refuse pour un étudiant l'e-mail d'un compte encadreur", () => {
    const r = analyserImport(
      [
        ["Classe", "Nom", "Prénom", "E-mail"],
        ["L3", "Ba", "Awa", "Prof@Ex.org"],
        ["L3", "Diop", "Fatou", "fatou@ex.org"],
      ],
      { classesExistantes: [], etudiantsExistants: [], emailsEncadrants: ["prof@ex.org"] }
    );
    expect(r.lignes.map((l) => l.statut)).toEqual(["compte_encadrant", "valide"]);
    expect(r.compteurs.compte_encadrant).toBe(1);
    expect(r.nouvellesClasses).toEqual(["L3"]);
    expect(
      verifierEtudiant(
        { prenom: "Awa", nom: "Ba", email: " PROF@ex.org " },
        "c1",
        new Map(),
        new Set(["prof@ex.org"])
      )?.message
    ).toBe("Cet e-mail est déjà utilisé par un compte encadreur.");
  });
});
