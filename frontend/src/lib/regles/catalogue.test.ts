import { describe, expect, it } from "vitest";

import { profilDeTest } from "@/lib/analyse/fixtures";
import type { OptionEncadrant, ReglageOption, RegleEncadrant } from "@/types";

import { NORMES_BIBLIOGRAPHIQUES, OPTIONS, optionParId } from "./bibliotheque";
import { construireCatalogue, decrirePortee, nomACopier, selectionner } from "./catalogue";
import { choixDecrits, consigneRegle, parametresEffectifs } from "./consignes";
import { libelleRegle, optionEnregistree, reglesDuProfil } from "./profil";
import { verifierRegleSaisie, verifierTextes } from "./service";

const regle: RegleEncadrant = {
  id: "r1",
  encadrantId: "e1",
  libelle: "Éthique",
  description: "",
  createdAt: "",
  updatedAt: "",
};
const option = (o: Partial<OptionEncadrant>): OptionEncadrant => ({
  id: "o1",
  encadrantId: "e1",
  regleId: "langue",
  libelle: "Phrases courtes",
  description: "Les phrases ne dépassent pas 30 mots.",
  portee: "partie",
  cible: null,
  createdAt: "",
  updatedAt: "",
  ...o,
});
const reglage = (r: Partial<ReglageOption>): ReglageOption => ({
  id: "g1",
  encadrantId: "e1",
  optionId: "PRE-INTERLIGNE",
  masquee: false,
  textes: null,
  parametres: null,
  updatedAt: "",
  ...r,
});
const LIVRABLES = new Set(["STR-INTRO", "STR-CONCLUSION"]);
const dans = (c: ReturnType<typeof construireCatalogue>, regleId: string, id: string) =>
  c.find((r) => r.id === regleId)!.options.find((o) => o.id === id)!;

describe("catalogue « Mes règles »", () => {
  it("contient les 4 règles standard, puis les règles et options créées", () => {
    const c = construireCatalogue({
      regles: [regle],
      options: [option({}), option({ id: "o2", regleId: "r1", libelle: "Consentement" })],
      reglages: [],
    });
    expect(c.map((r) => r.id)).toEqual(["presentation", "rigueur", "langue", "citations", "r1"]);
    expect(c.slice(0, 4).flatMap((r) => r.options.filter((o) => !o.creation))).toHaveLength(
      OPTIONS.length
    );
    expect(dans(c, "langue", "o1")).toMatchObject({ verification: "ia", personnelle: true });
    expect(dans(c, "r1", "o2").libelle).toBe("Consentement");
  });

  it("applique textes, valeurs par défaut et masquage sans toucher à la bibliothèque", () => {
    const c = construireCatalogue({
      regles: [],
      options: [],
      reglages: [
        reglage({
          textes: { libelle: "Interligne maison", description: "Bien aéré." },
          parametres: { interligne: "2" },
        }),
        reglage({ optionId: "PRE-FORMAT", masquee: true }),
      ],
    });
    const interligne = dans(c, "presentation", "PRE-INTERLIGNE");
    expect(interligne).toMatchObject({ libelle: "Interligne maison", modifiee: true });
    expect(dans(c, "presentation", "PRE-FORMAT").masquee).toBe(true);
    expect(optionParId("PRE-INTERLIGNE")!.libelle).toBe("Interligne");

    const choisie = selectionner(interligne, LIVRABLES);
    expect(choisie.parametres).toEqual({ interligne: "2" });
    const enregistree = optionEnregistree(choisie, "presentation")!;
    expect(consigneRegle(enregistree, choisie.parametres, "master")).toMatch(/Interligne double/);
    expect(enregistree.description).toBe("Bien aéré.");
    // Valeur changée dans le profil : conservée quand les textes sont remis à jour.
    expect(
      selectionner(interligne, LIVRABLES, { ...choisie, parametres: { interligne: "1" } })
    ).toMatchObject({ parametres: { interligne: "1" }, textes: { libelle: "Interligne maison" } });
  });

  it("un profil garde ses options même si « Mes règles » change ensuite", () => {
    const c = construireCatalogue({
      regles: [regle],
      options: [option({ regleId: "r1", cible: "STR-INTRO" })],
      reglages: [],
    });
    const profil = {
      ...profilDeTest(["STR-INTRO"]),
      regles: [
        {
          regleId: "r1",
          libelle: "Éthique",
          options: [selectionner(dans(c, "r1", "o1"), LIVRABLES)],
        },
      ],
    };
    const [r] = reglesDuProfil(profil);
    expect(r).toMatchObject({
      nomRegle: "Éthique",
      regle: { libelle: "Phrases courtes", cible: "STR-INTRO", personnelle: true },
    });
    expect(libelleRegle({ regleId: "citations" })).toMatch(/^Citations/);
  });

  it("ne recopie rien pour une option standard non modifiée", () => {
    const c = construireCatalogue({ regles: [], options: [], reglages: [] });
    expect(selectionner(dans(c, "langue", "LAN-NOUS"), LIVRABLES)).toEqual({
      optionId: "LAN-NOUS",
    });
  });

  it("propose dans un profil le lieu choisi dans « Mes règles », limité aux pages du profil", () => {
    const avecLieu = (lieu: ReglageOption["lieu"]) =>
      dans(
        construireCatalogue({
          regles: [],
          options: [],
          reglages: [reglage({ optionId: "LAN-TON", lieu })],
        }),
        "langue",
        "LAN-TON"
      );
    const option = avecLieu(["STR-INTRO", "STR-RESUME"]);
    expect(option.modifiee).toBe(true);
    const choisie = selectionner(option, LIVRABLES);
    expect(choisie.lieu).toEqual(["STR-INTRO"]);
    expect(optionEnregistree(choisie, "langue")?.lieu).toEqual(["STR-INTRO"]);
    expect(selectionner(avecLieu(["STR-RESUME"]), LIVRABLES).lieu).toBeUndefined();
    // Le choix fait dans le profil l'emporte, y compris le retour aux pages habituelles.
    expect(selectionner(option, LIVRABLES, { ...choisie, lieu: "toutes" }).lieu).toBe("toutes");
    expect(selectionner(option, LIVRABLES, { ...choisie, lieu: null }).lieu).toBeUndefined();
  });

  it("contrôle les saisies", () => {
    const c = construireCatalogue({ regles: [regle], options: [], reglages: [] });
    expect(verifierRegleSaisie({ libelle: " ethique ", description: "" }, c)?.champ).toBe(
      "libelle"
    );
    expect(verifierRegleSaisie({ libelle: "Éthique", description: "" }, c, "r1")).toBeNull();
    expect(verifierTextes({ libelle: "A", description: " " }, [])?.champ).toBe("description");
    expect(verifierTextes({ libelle: "A", description: "B" }, [])).toBeNull();
  });

  it("renomme ou retire une règle standard, sans l'effacer", () => {
    const c = construireCatalogue({
      regles: [],
      options: [],
      reglages: [
        reglage({ optionId: "langue", textes: { libelle: "Style", description: "" } }),
        reglage({ optionId: "rigueur", masquee: true }),
      ],
    });
    const langue = c.find((r) => r.id === "langue")!;
    expect(langue).toMatchObject({ libelle: "Style", modifiee: true, masquee: false });
    expect(nomACopier(langue)).toBe("Style");
    expect(c.find((r) => r.id === "rigueur")!.masquee).toBe(true);
    expect(nomACopier(c.find((r) => r.id === "citations")!)).toBeUndefined();
  });

  it("dit où l'option est vérifiée", () => {
    const pages = [{ id: "p1", modele: "STR-INTRO" as const, titre: "Introduction générale" }];
    expect(decrirePortee({ portee: "partie", cible: "STR-INTRO" }, pages)).toBe(
      "Page « Introduction générale »"
    );
    expect(decrirePortee({ portee: "document" }, pages)).toBe("Tout le document");
  });
});

describe("normes et police des titres", () => {
  it("décrit chaque norme bibliographique, avec un exemple", () => {
    for (const n of NORMES_BIBLIOGRAPHIQUES) {
      expect(n.description!.length).toBeGreaterThan(60);
      expect(n.exemple).toBeTruthy();
    }
    const norme = optionParId("CIT-NORME")!;
    expect(choixDecrits(norme, { norme: "IEEE" }, "master").map((c) => c.valeur)).toEqual(["IEEE"]);
    expect(choixDecrits(optionParId("PRE-INTERLIGNE")!, {}, "master")).toEqual([]);
  });

  it("rédige la consigne avec la police et la taille de chaque niveau", () => {
    const titres = optionParId("PRE-POLICE-TITRES")!;
    expect(parametresEffectifs(titres, { taille2: "15" }, "master")).toMatchObject({
      taille1: "16",
      taille2: "15",
    });
    expect(consigneRegle(titres, { police1: "Arial", taille1: "18" }, "master")).toContain(
      "niveau 1 en Arial, 18 pt"
    );
  });
});
