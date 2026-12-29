import { describe, expect, it } from "vitest";

import { profilDeTest } from "@/lib/analyse/fixtures";
import { cartesKanban } from "@/lib/analyse/kanban";
import {
  calendrierDepuisSaisie,
  delai,
  echeanceDe,
  jourLocal,
  lignesCalendrier,
  pointCalendrier,
} from "@/lib/calendrier";
import { profilDuMemoire } from "@/lib/memoire";
import type { EtatKanban, EtatLivrable, PlanCorps } from "@/types";

const PAGES = ["STR-INTRO", "STR-DEVELOPPEMENT", "STR-CONCLUSION"];
const profil = (plan?: PlanCorps) => ({ ...profilDeTest(PAGES), ...(plan ? { plan } : {}) });
const libre = profil({ type: "libre", min: 1, max: 3 });
const memoire = {
  parties: [
    { id: "a", titre: "Cadre" },
    { id: "b", titre: "Terrain" },
  ],
};
const cartes = (etats: Record<string, EtatKanban>) =>
  cartesKanban(
    profilDuMemoire(libre, memoire),
    Object.entries(etats).map(([livrableId, etat]) => ({ livrableId, etat }) as EtatLivrable)
  );

describe("lignes du calendrier", () => {
  it("propose une date par chapitre, jusqu'au maximum d'un plan libre", () => {
    expect(lignesCalendrier(libre).map((l) => [l.cle, l.nom, Boolean(l.precision)])).toEqual([
      ["STR-INTRO", "Introduction générale", false],
      ["chapitre-1", "Chapitre 1", false],
      ["chapitre-2", "Chapitre 2", true],
      ["chapitre-3", "Chapitre 3", true],
      ["STR-CONCLUSION", "Conclusion générale", false],
      ["__document__", "Ensemble du document", false],
    ]);
  });

  it("reprend les titres d'un plan imposé, et le corps du texte d'un profil sans plan", () => {
    const impose = profil({ type: "impose", parties: [{ id: "x", titre: "Cadre théorique" }] });
    expect(lignesCalendrier(impose)[1]).toEqual({
      cle: "chapitre-1",
      nom: "Chapitre 1 : Cadre théorique",
      precision: null,
    });
    expect(lignesCalendrier(profil())[1].cle).toBe("STR-DEVELOPPEMENT");
  });

  it("retire les dates vides et celles d'un livrable absent du nouveau profil", () => {
    const saisie = { "STR-INTRO": "2027-01-10", "chapitre-1": "", "STR-RESUME": "2027-01-05" };
    expect(calendrierDepuisSaisie(saisie, lignesCalendrier(libre))).toEqual({
      "STR-INTRO": "2027-01-10",
    });
  });
});

describe("dates limites d'un étudiant", () => {
  const dates = {
    "STR-INTRO": "2027-01-10",
    "chapitre-1": "2027-01-20",
    "chapitre-2": "2027-02-10",
    "chapitre-3": "2027-01-01",
    "STR-CONCLUSION": "2027-02-10",
  };
  const point = (etats: Record<string, EtatKanban>, jour: string) => {
    const { retards, prochaine } = pointCalendrier(cartes(etats), dates, jour);
    return [retards.map((l) => l.id), prochaine?.livrable.id ?? null];
  };

  it("applique la date d'un numéro de chapitre au chapitre de l'étudiant", () => {
    expect(echeanceDe(dates, { id: "b", chapitre: 2 })).toBe("2027-02-10");
    expect(echeanceDe(undefined, { id: "b" })).toBeNull();
  });

  it("n'est en retard qu'après la fin du jour prévu", () => {
    expect(point({}, "2027-01-10")).toEqual([[], "STR-INTRO"]);
    // Le chapitre 3, que cet étudiant n'a pas prévu, n'est jamais en retard.
    expect(point({}, "2027-01-11")).toEqual([["STR-INTRO"], "a"]);
  });

  it("ne compte plus en retard un livrable déposé, même à revoir", () => {
    expect(point({ "STR-INTRO": "a_revoir", a: "depose" }, "2027-01-30")).toEqual([[], "b"]);
  });

  it("ignore un livrable facultatif", () => {
    const facultatif = cartes({}).map((c) => ({
      ...c,
      livrable: { ...c.livrable, obligatoire: false },
    }));
    expect(pointCalendrier(facultatif, dates, "2027-12-31")).toEqual({
      retards: [],
      prochaine: null,
    });
  });
});

describe("jours", () => {
  it("donne le jour local et le délai en clair", () => {
    expect(jourLocal(new Date(2027, 0, 5, 0, 30))).toBe("2027-01-05");
    expect(jourLocal(new Date(2027, 0, 5, 23, 59))).toBe("2027-01-05");
    const depuis = (jour: string) => delai(jour, "2026-12-31");
    expect(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-31"].map(depuis)).toEqual([
      "passée",
      "aujourd'hui",
      "demain",
      "dans 31 jours",
    ]);
  });
});
