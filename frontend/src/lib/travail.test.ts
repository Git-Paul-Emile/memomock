import { describe, expect, it } from "vitest";

import {
  activite,
  bilanParLivrable,
  comparerTextes,
  delaiMoyenReponse,
  evolutions,
  formatDuree,
  pointsAnalyse,
} from "@/lib/travail";
import type { Commentaire, ResultatRegle, SectionDetectee } from "@/types";

const depot = (numero: number, jour: string, livrableId: string | null = null) => ({
  id: `d${numero}`,
  numero,
  type: livrableId ? ("partiel" as const) : ("complet" as const),
  livrableId,
  createdAt: `${jour}T12:00:00`,
});
const types = (avant: string, apres: string) =>
  comparerTextes(avant, apres).paragraphes.map((p) => p.type);

describe("activité dans le temps", () => {
  it("mesure les périodes sans dépôt, celle qui dure encore comprise", () => {
    const a = activite([depot(3, "2026-12-01"), depot(2, "2026-11-11")], [], "2026-12-29")!;
    expect(a.etapes.map((e) => e.joursAvant)).toEqual([null, 20]);
    expect(a.joursDepuisDernier).toBe(28);
    expect(a.plusLongSilence).toBe(28);
    expect(activite([])).toBeNull();
  });

  it("garde les dates des versions purgées, sans les compter deux fois", () => {
    const ancien = { ...depot(1, "2026-10-01"), livrableIds: ["a"] };
    const a = activite([depot(2, "2026-10-31")], [ancien, { ...ancien, numero: 2 }], "2026-10-31")!;
    expect(a.etapes.map((e) => [e.depot.numero, e.ancien])).toEqual([
      [1, true],
      [2, false],
    ]);
    expect(a.plusLongSilence).toBe(30);
  });
});

describe("texte changé entre deux versions", () => {
  const A = "Le suivi des mémoires reste difficile au Sénégal.";
  const B = "Les encadreurs manquent de temps pour relire chaque version.";

  it("compte les mots ajoutés et supprimés d'un paragraphe modifié", () => {
    const c = comparerTextes(
      `${A}\n${B}`,
      `${A.replace("reste difficile", "est difficile")}\n${B}`
    );
    expect(c).toMatchObject({ motsAjoutes: 1, motsSupprimes: 1 });
    expect(c.paragraphes).toHaveLength(1);
    expect(c.paragraphes[0].type).toBe("modifie");
  });

  it("distingue un paragraphe ajouté, supprimé ou remplacé", () => {
    expect(types(A, `${A}\n${B}`)).toEqual(["ajoute"]);
    expect(types(`${A}\n${B}`, A)).toEqual(["supprime"]);
    expect(types(A, B)).toEqual(["ajoute", "supprime"]);
    expect(comparerTextes(A, B)).toMatchObject({ motsAjoutes: 9, motsSupprimes: 8 });
  });

  it("ignore les déplacements, les espaces et les numéros de titres", () => {
    expect(types(`## Chapitre 1 : Avant\n${A}\n${B}`, `## 2. Avant\n${B}\n\n  ${A}  `)).toEqual([]);
  });

  it("compte un paragraphe recopié une seconde fois", () => {
    expect(types(A, `${A}\n${A}`)).toEqual(["ajoute"]);
  });

  it("reste rapide sur un texte long entièrement réécrit", () => {
    const long = (mot: string) =>
      Array.from({ length: 2000 }, (_, i) => `${mot}${i} travaille dans une ville ${mot}`).join(
        "\n"
      );
    const debut = performance.now();
    comparerTextes(long("alpha"), long("omega"));
    expect(performance.now() - debut).toBeLessThan(5000);
  });
});

describe("évolution des livrables", () => {
  const section = (livrableId: string, debut: number, fin: number): SectionDetectee => ({
    livrableId,
    trouvee: true,
    debut,
    fin,
    titre: null,
  });

  it("compare un document complet au dernier dépôt de chaque partie", () => {
    const texte = "Un début simple.\nLe corps du chapitre.";
    const livrableIds = ["ch1", "intro"];
    const e = evolutions([
      {
        depot: depot(3, "2026-12-01"),
        texte,
        analyse: {
          sections: [
            section("intro", 0, 16),
            section("ch1", 17, texte.length),
            section("corps", 17, texte.length),
          ],
        },
        livrableIds,
      },
      {
        depot: depot(1, "2026-11-01", "intro"),
        texte: "Un début.",
        analyse: null,
        livrableIds: [],
      },
      {
        depot: depot(2, "2026-11-02", "intro"),
        texte: "Un début simple.",
        analyse: null,
        livrableIds: [],
      },
    ]);
    const [ch1, intro, ...autres] = e.get("d3")!.livrables;
    // Une partie qui n'est pas suivie n'apparaît pas.
    expect(autres).toEqual([]);
    expect(intro.comparaison).toMatchObject({ numero: 2, changements: { paragraphes: [] } });
    expect(ch1).toMatchObject({ comparaison: null, precedenteEffacee: false, mots: 4 });
  });

  it("signale une version précédente purgée et un document non analysé", () => {
    const e = evolutions(
      [
        {
          depot: depot(5, "2026-12-01", "intro"),
          texte: "Un début.",
          analyse: null,
          livrableIds: [],
        },
        { depot: depot(6, "2026-12-02"), texte: "Un début.", analyse: null, livrableIds: [] },
      ],
      [{ ...depot(1, "2026-10-01", "intro"), livrableIds: ["intro"] }]
    );
    expect(e.get("d5")!.livrables[0].precedenteEffacee).toBe(true);
    expect(e.get("d6")).toMatchObject({ decoupee: false, livrables: [] });
  });
});

describe("traitement des corrections", () => {
  const r = (regleId: string, statut: ResultatRegle["statut"], livrableId = "intro") =>
    ({ regleId, statut, livrableId, source: "locale" }) as ResultatRegle;
  const depots = [depot(1, "2026-11-01", "intro"), depot(2, "2026-11-05", "intro")];
  const analyses = [
    {
      depotId: "d2",
      sections: [],
      resultats: [r("A", "respectee"), r("B", "non_evaluee"), r("C", "non_respectee")],
    },
    {
      depotId: "d1",
      sections: [],
      resultats: [r("A", "non_respectee"), r("B", "non_respectee"), r("D", "respectee")],
    },
  ];

  it("ne compte comme corrigé qu'un point vérifié de nouveau", () => {
    expect(pointsAnalyse(analyses, depots).get("intro")).toEqual({ signales: 3, corriges: 1 });
  });

  it("mesure le délai de chaque réponse depuis la dernière demande", () => {
    const e = (type: string, date: string) => ({ type, date }) as Commentaire["echanges"][number];
    const commentaires = [
      {
        createdAt: "2026-11-01T08:00:00Z",
        echanges: [
          e("reponse", "2026-11-01T10:00:00Z"),
          e("reouverture", "2026-11-05T08:00:00Z"),
          e("reponse", "2026-11-05T12:00:00Z"),
        ],
      },
      { createdAt: "2026-11-01T08:00:00Z", echanges: [] },
    ];
    expect(formatDuree(delaiMoyenReponse(commentaires)!)).toBe("3 heures");
    expect(delaiMoyenReponse([commentaires[1]])).toBeNull();
    expect(formatDuree(3 * 86_400_000)).toBe("3 jours");
    expect(formatDuree(60_000)).toBe("moins d'une heure");
  });

  it("rassemble versions, points et commentaires par livrable", () => {
    const [intro, ...autres] = bilanParLivrable({
      livrableIds: ["intro", "jamais-depose"],
      depots,
      anciens: [{ ...depot(0, "2026-10-01"), livrableIds: ["intro"] }],
      analyses,
      commentaires: [
        { livrableId: "intro", statut: "clos" },
        { livrableId: "intro", statut: "ouvert" },
      ],
    });
    expect(autres).toEqual([]);
    expect(intro).toMatchObject({ versions: 3, commentaires: { total: 2, traites: 1 } });
    expect(intro.dernierDepot).toContain("2026-11-05");
  });
});
