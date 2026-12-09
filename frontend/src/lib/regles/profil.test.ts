import { describe, expect, it } from "vitest";

import { REGLES } from "./bibliotheque";
import { construireLivrables, validerProfil } from "./profil";

describe("bibliothèque des règles", () => {
  it("a des identifiants uniques et des cibles valides", () => {
    const ids = REGLES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of REGLES) if (r.cible) expect(ids).toContain(r.cible);
  });
});

describe("profil pédagogique", () => {
  it("ordonne les livrables comme la bibliothèque et conserve le caractère obligatoire choisi", () => {
    const selection = [
      { regleId: "STR-BIBLIO" },
      { regleId: "STR-INTRO" },
      { regleId: "LAN-NOUS" },
    ];
    const livrables = construireLivrables(selection);
    expect(livrables.map((l) => l.id)).toEqual(["STR-INTRO", "STR-BIBLIO"]);
    const modifies = livrables.map((l) =>
      l.id === "STR-BIBLIO" ? { ...l, obligatoire: false } : l
    );
    expect(
      construireLivrables(selection, modifies).find((l) => l.id === "STR-BIBLIO")?.obligatoire
    ).toBe(false);
  });

  it("exige nom, filière, une règle de structure et l'option des règles à choix", () => {
    expect(
      validerProfil({ nom: "", filiere: "", regles: [{ regleId: "CIT-NORME" }] })
    ).toHaveLength(4);
    expect(
      validerProfil({
        nom: "P",
        filiere: "F",
        regles: [{ regleId: "STR-INTRO" }, { regleId: "CIT-NORME", option: "IEEE" }],
      })
    ).toEqual([]);
  });
});
