import { describe, expect, it } from "vitest";

import { profilDeTest } from "@/lib/analyse/fixtures";
import { PARTIES_RECONNUES } from "@/lib/pages/bibliotheque";
import type { PageStandard } from "@/types";

import { OPTIONS, ORDRE_REGLES, optionParId } from "./bibliotheque";
import { consigneRegle, parametresEffectifs } from "./consignes";
import {
  avecCorpsDuTexte,
  construireLivrables,
  reglesDuProfil,
  sansPagesRetirees,
  validerProfil,
} from "./profil";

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
    const modeles = PARTIES_RECONNUES.map((p) => p.modele);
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
    expect(consigneRegle(interligne, { interligne: "2" }, "master")).toMatch(/Interligne double/);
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

  it("place le corps du texte entre l'introduction et la suite, une seule fois", () => {
    const ids = (...modeles: string[]) =>
      avecCorpsDuTexte(construireLivrables(modeles.map((m, i) => page(m, i)))).map((l) => l.id);
    const corps = "STR-DEVELOPPEMENT";
    expect(ids("STR-RESUME", "STR-INTRO", "STR-BIBLIO")).toEqual([
      "STR-RESUME",
      "STR-INTRO",
      corps,
      "STR-BIBLIO",
    ]);
    expect(ids("STR-RESUME", "STR-CONCLUSION")).toEqual(["STR-RESUME", corps, "STR-CONCLUSION"]);
    expect(ids("STR-RESUME")).toEqual(["STR-RESUME", corps]);
    const ancien = avecCorpsDuTexte(construireLivrables([page("STR-INTRO", 0)])).map((l) => ({
      ...l,
      pageId: "ancienne-page",
      obligatoire: false,
    }));
    const [intro, nouveau, ...reste] = avecCorpsDuTexte(ancien);
    expect([intro.id, nouveau.id, nouveau.obligatoire, reste]).toEqual([
      "STR-INTRO",
      corps,
      true,
      [],
    ]);
  });

  it("exige des pages valides quand une option est limitée à des pages précises", () => {
    const avecLieu = (lieu: string[]) => {
      const profil = profilDeTest(["STR-INTRO", "LAN-TON"]);
      profil.regles[0].options[0].lieu = lieu;
      return profil;
    };
    expect(validerProfil(avecLieu(["STR-INTRO"]))).toEqual([]);
    expect(validerProfil(avecLieu([]))[0]).toMatch(/au moins une page/);
    expect(validerProfil(avecLieu(["STR-RESUME"]))[0]).toMatch(/n'est pas sélectionnée/);
    const profil = avecLieu(["STR-INTRO", "STR-RESUME"]);
    expect(sansPagesRetirees(profil.regles, profil.livrables)[0].options[0].lieu).toEqual([
      "STR-INTRO",
    ]);
  });

  it("le corps du texte ne suffit pas à faire un profil", () => {
    const valide = profilDeTest(["STR-INTRO"]);
    expect(validerProfil({ ...valide, livrables: avecCorpsDuTexte([]) })).toHaveLength(1);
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
