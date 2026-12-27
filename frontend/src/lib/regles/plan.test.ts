import { describe, expect, it } from "vitest";

import { profilDeTest } from "@/lib/analyse/fixtures";
import type { PlanCorps } from "@/types";

import {
  PARTIES_MAX,
  decrirePlan,
  nettoyerTitrePartie,
  planDepuisSaisie,
  saisieDepuisPlan,
  validerPlan,
} from "./plan";
import { validerProfil } from "./profil";

const libre = (min: number, max: number): PlanCorps => ({ type: "libre", min, max });
const impose = (...titres: string[]): PlanCorps => ({
  type: "impose",
  parties: titres.map((titre, i) => ({ id: `p${i}`, titre })),
});
const pages = [{ nom: "Introduction générale" }, { nom: "Méthodologie" }];

describe("plan du corps", () => {
  it("contrôle les limites d'un plan libre", () => {
    expect(validerPlan(libre(2, 5), pages)).toEqual([]);
    expect(validerPlan(libre(3, 3), pages)).toEqual([]);
    expect(validerPlan(libre(5, 2), pages)[0]).toMatch(/minimum dépasse/);
    for (const [min, max] of [
      [0, 3],
      [1, PARTIES_MAX + 1],
      [1.5, 3],
      [NaN, 3],
    ])
      expect(validerPlan(libre(min, max), pages)[0]).toMatch(/nombres entiers/);
    const vide = planDepuisSaisie({ ...saisieDepuisPlan(null), max: "" });
    expect(validerPlan(vide, pages)).toHaveLength(1);
  });

  it("refuse un plan imposé vide, sans titre ou trop long", () => {
    expect(validerPlan(impose("Cadre théorique", "Résultats"), pages)).toEqual([]);
    expect(validerPlan(impose(), pages)[0]).toMatch(/au moins un chapitre/);
    expect(validerPlan(impose("Cadre théorique", "  "), pages)[0]).toMatch(/chapitre 2/);
    const trop = Array.from({ length: PARTIES_MAX + 1 }, (_, i) => `Thème ${i}`);
    expect(validerPlan(impose(...trop), pages)).toEqual([
      `Plan du corps : ${PARTIES_MAX} chapitres au maximum.`,
    ]);
  });

  it("repère les titres en double malgré la casse, les accents et le numéro", () => {
    expect(validerPlan(impose("Résultats", "Cadre", "Chapitre 3 : RESULTATS"), pages)).toEqual([
      "Plan du corps : les chapitres 1 et 3 ont le même titre.",
    ]);
  });

  it("refuse un titre déjà porté par une page du document", () => {
    expect(validerPlan(impose("methodologie"), pages)[0]).toMatch(/désigne déjà une page/);
    expect(validerPlan(impose("Conclusion"), [])[0]).toMatch(/désigne déjà une page/);
    expect(validerPlan(impose("Conclusion des essais"), pages)).toEqual([]);
  });

  it("retire le numéro saisi devant le titre, sans abîmer les autres titres", () => {
    expect(nettoyerTitrePartie(" Chapitre 2 :  Cadre   théorique ")).toBe("Cadre théorique");
    expect(nettoyerTitrePartie("Partie II - Résultats")).toBe("Résultats");
    expect(nettoyerTitrePartie("1. Contexte")).toBe("Contexte");
    for (const t of ["Chapitre 1", "3D et impression", "2024 : une année charnière", "Vie locale"])
      expect(nettoyerTitrePartie(t)).toBe(t);
  });

  it("garde le plan à l'identique après un aller-retour dans l'écran", () => {
    for (const plan of [libre(1, 4), impose("Cadre théorique", "Résultats")])
      expect(planDepuisSaisie(saisieDepuisPlan(plan))).toEqual(plan);
  });

  it("décrit le plan en clair", () => {
    expect(decrirePlan(libre(2, 5))).toBe("Plan libre : 2 à 5 chapitres");
    expect(decrirePlan(libre(1, 1))).toBe("Plan libre : 1 chapitre");
    expect(decrirePlan(impose("A", "B", "C"))).toBe("Plan imposé : 3 chapitres");
  });

  it("bloque l'enregistrement du profil, mais accepte un ancien profil sans plan", () => {
    const profil = profilDeTest(["STR-INTRO"]);
    expect(validerProfil(profil)).toEqual([]);
    expect(validerProfil({ ...profil, plan: libre(4, 2) })).toHaveLength(1);
  });
});
