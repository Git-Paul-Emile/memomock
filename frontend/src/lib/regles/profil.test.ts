import { describe, expect, it } from "vitest";

import { profilDeTest } from "@/lib/analyse/fixtures";
import { PAGES_PAR_DEFAUT } from "@/lib/pages/bibliotheque";
import type { PageStandard } from "@/types";

import { OPTIONS, ORDRE_REGLES, optionParId } from "./bibliotheque";
import { consigneRegle, parametresEffectifs } from "./consignes";
import { construireLivrables, reglesDuProfil, validerProfil } from "./profil";

const page = (modele: string | null, ordre: number, titre = "Page"): PageStandard => ({
  id: `page-${modele ?? titre}`,
  encadrantId: "e1",
  categorie: "Structure du document",
  titre,
  description: "",
  modele: modele as PageStandard["modele"],
  obligatoireParDefaut: true,
  ordre,
  createdAt: "",
  updatedAt: "",
});

describe("bibliothèque des règles", () => {
  it("a des identifiants uniques, quatre règles et des cibles valides", () => {
    const ids = OPTIONS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(OPTIONS.map((o) => o.regle))).toEqual(new Set(ORDRE_REGLES));
    const modeles = PAGES_PAR_DEFAUT.map((p) => p.modele);
    for (const r of OPTIONS) if (r.cible) expect(modeles).toContain(r.cible);
  });

  it("propose des valeurs par défaut présentes dans les listes de choix", () => {
    for (const o of OPTIONS) {
      for (const p of o.parametres ?? []) {
        if (p.defaut) expect(p.choix.map((c) => c.valeur)).toContain(p.defaut);
      }
    }
  });

  it("complète la consigne avec les valeurs choisies et ignore une valeur inconnue", () => {
    const interligne = optionParId("PRE-INTERLIGNE")!;
    expect(consigneRegle(interligne, { interligne: "2" }, "master")).toMatch(/interligne double/);
    expect(consigneRegle(interligne, {}, "master")).not.toMatch(/\{/);
    expect(parametresEffectifs(interligne, { interligne: "7" }, "master").interligne).toBe(
      interligne.parametres![0].defaut
    );
    const volume = optionParId("PRE-VOLUME")!;
    expect(parametresEffectifs(volume, {}, "licence")).toEqual({ min: "40", max: "70" });
  });
});

describe("profil pédagogique", () => {
  it("ordonne les livrables comme les pages et conserve le caractère obligatoire choisi", () => {
    const pages = [page("STR-BIBLIO", 9), page("STR-INTRO", 6), page(null, 20, "Avant-propos")];
    const livrables = construireLivrables(pages);
    expect(livrables.map((l) => l.id)).toEqual(["STR-INTRO", "STR-BIBLIO", "page-Avant-propos"]);
    const modifies = livrables.map((l) =>
      l.id === "STR-BIBLIO" ? { ...l, obligatoire: false } : l
    );
    expect(
      construireLivrables(pages, modifies).find((l) => l.id === "STR-BIBLIO")?.obligatoire
    ).toBe(false);
  });

  it("n'applique que les options des règles activées, avec leurs paramètres", () => {
    const profil = profilDeTest(["STR-INTRO", "CIT-NORME"], { "CIT-NORME": { norme: "IEEE" } });
    expect(reglesDuProfil(profil)).toEqual([
      {
        regle: optionParId("CIT-NORME"),
        nomRegle: "Citations, références et intégrité académique",
        parametres: { norme: "IEEE" },
      },
    ]);
  });

  it("exige nom, filière, une page et une option par règle activée", () => {
    expect(
      validerProfil({
        nom: "",
        filiere: "",
        livrables: [],
        regles: [{ regleId: "citations", options: [] }],
      })
    ).toHaveLength(4);
    const valide = profilDeTest(["STR-INTRO", "CIT-NORME"]);
    expect(validerProfil(valide)).toEqual([]);
    expect(
      validerProfil({
        ...valide,
        regles: [
          {
            regleId: "presentation",
            options: [{ optionId: "PRE-VOLUME", parametres: { min: "100", max: "50" } }],
          },
        ],
      })
    ).toEqual(["Volume du document : le minimum dépasse le maximum."]);
  });
});
