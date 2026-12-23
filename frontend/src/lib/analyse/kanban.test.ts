import { describe, expect, it } from "vitest";

import { LIVRABLE_DOCUMENT, type Analyse, type ResultatRegle } from "@/types";

import { comparerAnalyses } from "./comparaison";
import { profilDeTest } from "./fixtures";
import {
  cartesDeColonne,
  cartesKanban,
  etatsApresAnalyse,
  etatsApresDepot,
  progression,
} from "./kanban";
import { localiser } from "./surlignage";

const profil = profilDeTest([
  "STR-INTRO",
  "STR-CONCLUSION",
  "STR-ANNEXES",
  "PRE-FORMAT",
  "LAN-NOUS",
]);

const r = (
  regleId: string,
  livrableId: string,
  statut: ResultatRegle["statut"]
): ResultatRegle => ({
  regleId,
  livrableId,
  statut,
  source: "locale",
});

function analyse(
  resultats: ResultatRegle[],
  trouvees: string[]
): Pick<Analyse, "id" | "sections" | "resultats"> {
  return {
    id: "a1",
    resultats,
    sections: ["STR-INTRO", "STR-CONCLUSION", "STR-ANNEXES"].map((livrableId) => ({
      livrableId,
      trouvee: trouvees.includes(livrableId),
      debut: 0,
      fin: 0,
      titre: null,
    })),
  };
}

describe("Kanban", () => {
  it("crée les livrables à partir des pages sélectionnées, avec la carte « Ensemble du document »", () => {
    expect(profil.livrables.map((l) => [l.id, l.obligatoire])).toEqual([
      ["STR-INTRO", true],
      ["STR-CONCLUSION", true],
      ["STR-ANNEXES", false],
    ]);
    expect(cartesKanban(profil, []).map((c) => c.livrable.id)).toContain(LIVRABLE_DOCUMENT);
    expect(cartesKanban(profil, []).every((c) => c.etat === "a_deposer")).toBe(true);
  });

  it("passe en « Déposé » les livrables couverts par le dépôt", () => {
    const partiel = etatsApresDepot(profil, {
      id: "d1",
      etudiantId: "s1",
      type: "partiel",
      livrableId: "STR-INTRO",
    });
    expect(partiel.map((e) => [e.livrableId, e.etat])).toEqual([["STR-INTRO", "depose"]]);
    const complet = etatsApresDepot(profil, {
      id: "d1",
      etudiantId: "s1",
      type: "complet",
      livrableId: null,
    });
    expect(complet).toHaveLength(4);
  });

  it("ne place « À revoir » que la partie concernée", () => {
    const etats = etatsApresAnalyse(
      profil,
      { id: "d1", etudiantId: "s1", type: "complet", livrableId: null },
      analyse(
        [
          r("LAN-NOUS", "STR-INTRO", "non_respectee"),
          r("LAN-NOUS", "STR-CONCLUSION", "respectee"),
          r("PRE-FORMAT", LIVRABLE_DOCUMENT, "non_evaluee"),
        ],
        ["STR-INTRO", "STR-CONCLUSION"]
      )
    );
    expect(Object.fromEntries(etats.map((e) => [e.livrableId, e.etat]))).toEqual({
      "STR-INTRO": "a_revoir",
      "STR-CONCLUSION": "conforme",
      "STR-ANNEXES": "a_deposer",
      [LIVRABLE_DOCUMENT]: "conforme",
    });
    expect(progression(profil, etats)).toMatchObject({ total: 3, conformes: 2, aRevoir: 1 });
  });

  it("garde tous les livrables dans « À déposer », grisés quand ils sont déjà déposés", () => {
    const etats = etatsApresDepot(profil, {
      id: "d1",
      etudiantId: "s1",
      type: "partiel",
      livrableId: "STR-INTRO",
    });
    const cartes = cartesKanban(profil, etats);
    const aDeposer = cartesDeColonne(cartes, "a_deposer");
    expect(aDeposer).toHaveLength(cartes.length);
    expect(aDeposer.filter((c) => c.copie).map((c) => c.carte.livrable.id)).toEqual(["STR-INTRO"]);
    expect(cartesDeColonne(cartes, "depose").map((c) => [c.carte.livrable.id, c.copie])).toEqual([
      ["STR-INTRO", false],
    ]);
  });

  it("un dépôt partiel ne modifie que son livrable", () => {
    const etats = etatsApresAnalyse(
      profil,
      { id: "d2", etudiantId: "s1", type: "partiel", livrableId: "STR-INTRO" },
      analyse([], [])
    );
    expect(etats.map((e) => [e.livrableId, e.etat])).toEqual([["STR-INTRO", "conforme"]]);
  });
});

describe("comparaison d'analyses", () => {
  it("classe les écarts en corrigés, persistants et nouveaux", () => {
    const avant = {
      resultats: [
        r("A", "L1", "non_respectee"),
        r("B", "L1", "non_respectee"),
        r("C", "L1", "respectee"),
        r("D", "L2", "non_respectee"),
      ],
    };
    const apres = {
      resultats: [
        r("A", "L1", "respectee"),
        r("B", "L1", "non_respectee"),
        r("C", "L1", "non_respectee"),
      ],
    };
    const c = comparerAnalyses(avant, apres);
    expect(c.corrigees.map((e) => e.regleId)).toEqual(["A"]);
    expect(c.persistantes.map((e) => e.regleId)).toEqual(["B"]);
    expect(c.nouvelles.map((e) => e.regleId)).toEqual(["C"]);
    // D n'a pas été réévaluée : ni corrigée ni nouvelle.
  });
});

describe("localiser", () => {
  it("retrouve un extrait malgré des espaces différents", () => {
    const texte = "Début.\nUne phrase   avec\nespaces. Fin.";
    const pos = localiser(texte, "phrase avec espaces")!;
    expect(texte.slice(pos.debut, pos.fin)).toBe("phrase   avec\nespaces");
    expect(localiser(texte, "absent")).toBeNull();
  });
});
