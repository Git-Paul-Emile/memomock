import { describe, expect, it, vi } from "vitest";

import { LIVRABLE_DOCUMENT, REGLE_CONTENU_PAGE, REGLE_PAGE } from "@/types";

import { MEMOIRE, profilDeTest as profilAvec } from "./fixtures";
import { analyserDepot } from "./moteur";

const depotComplet = { type: "complet" as const, livrableId: null, miseEnForme: null };

/** Règles d'une requête, sans celles qui vérifient le contenu de chaque page. */
const sansContenu = (regles: { id: string }[]) =>
  regles.filter((r) => !r.id.startsWith("CONTENU:"));

describe("moteur d'analyse", () => {
  it("rattache chaque résultat au bon livrable et signale une partie obligatoire absente", async () => {
    const profil = profilAvec([
      "STR-INTRO",
      "STR-DEVELOPPEMENT",
      "STR-CONCLUSION",
      "STR-ANNEXES",
      "LAN-NOUS",
    ]);
    const sansConclusion = MEMOIRE.replace("## Conclusion générale", "## Fin");
    const r = await analyserDepot({ depot: depotComplet, texte: sansConclusion, profil }, vi.fn());
    const nous = r.resultats.filter((x) => x.regleId === "LAN-NOUS");
    expect(nous.find((x) => x.livrableId === "STR-DEVELOPPEMENT")?.statut).toBe("non_respectee");
    expect(nous.find((x) => x.livrableId === "STR-INTRO")?.statut).toBe("respectee");
    expect(
      r.resultats.find((x) => x.regleId === REGLE_PAGE && x.livrableId === "STR-CONCLUSION")
    ).toMatchObject({
      statut: "non_respectee",
      livrableId: "STR-CONCLUSION",
    });
    expect(r.source).toBe("locale");
  });

  it("rattache à « Ensemble du document » une règle dont la partie cible n'est pas un livrable", async () => {
    const profil = profilAvec(["STR-CONCLUSION", "RIG-HYPOTHESES"]);
    const appelIa = vi.fn().mockResolvedValue(null);
    const r = await analyserDepot({ depot: depotComplet, texte: MEMOIRE, profil }, appelIa);
    expect(r.resultats.find((x) => x.regleId === "RIG-HYPOTHESES")?.livrableId).toBe(
      LIVRABLE_DOCUMENT
    );
    expect(appelIa).toHaveBeenCalledTimes(1);
  });

  it("transmet à l'IA les seules règles « ia » et intègre ses évaluations", async () => {
    const profil = profilAvec([
      "STR-INTRO",
      "STR-CONCLUSION",
      "RIG-PROBLEMATIQUE",
      "LAN-ORTHOGRAPHE",
      "PRE-FORMAT",
    ]);
    const appelIa = vi.fn().mockImplementation(async (requete) => ({
      source: "gemini",
      modele: "test",
      evaluations: [
        {
          regleId: "RIG-PROBLEMATIQUE",
          livrableId: "STR-INTRO",
          statut: "respectee",
          erreur: null,
          extrait: null,
          explication: null,
          recommandation: null,
        },
        {
          regleId: "LAN-ORTHOGRAPHE",
          livrableId: "STR-CONCLUSION",
          statut: "non_respectee",
          erreur: "Faute",
          extrait: "Nous avons conçu",
          explication: "x",
          recommandation: "y",
        },
        {
          regleId: "PRE-FORMAT",
          livrableId: LIVRABLE_DOCUMENT,
          statut: "non_respectee",
          erreur: "ignorée",
          extrait: null,
          explication: null,
          recommandation: null,
        },
      ],
      _requete: requete,
    }));
    const r = await analyserDepot({ depot: depotComplet, texte: MEMOIRE, profil }, appelIa);
    const requete = appelIa.mock.calls[0][0];
    expect(
      sansContenu(requete.regles)
        .map((x) => x.id)
        .sort()
    ).toEqual(["LAN-ORTHOGRAPHE", "RIG-PROBLEMATIQUE"]);
    expect(requete.parties.map((x: { livrableId: string }) => x.livrableId)).toContain("STR-INTRO");
    // L'IA reçoit la consigne détaillée de l'option, pas seulement son nom.
    expect(
      requete.regles.find((x: { id: string }) => x.id === "RIG-PROBLEMATIQUE").consigne.length
    ).toBeGreaterThan(20);
    expect(r.source).toBe("gemini");
    expect(
      r.resultats.find((x) => x.regleId === "LAN-ORTHOGRAPHE" && x.livrableId === "STR-CONCLUSION")
        ?.statut
    ).toBe("non_respectee");
    // Une règle « ia » non renvoyée par l'IA est « non évaluée », jamais « respectée ».
    expect(
      r.resultats.find((x) => x.regleId === "LAN-ORTHOGRAPHE" && x.livrableId === "STR-INTRO")
        ?.statut
    ).toBe("non_evaluee");
    // PRE-FORMAT est vérifiée localement : la réponse de l'IA à son sujet est ignorée.
    expect(
      r.resultats.filter((x) => x.regleId === "PRE-FORMAT").every((x) => x.source === "locale")
    ).toBe(true);
  });

  it("dépôt partiel : n'évalue que les règles du livrable déposé", async () => {
    const profil = profilAvec(["STR-INTRO", "STR-BIBLIO", "LAN-NOUS", "CIT-NORME", "PRE-VOLUME"], {
      "CIT-NORME": { norme: "APA 7" },
    });
    const r = await analyserDepot(
      {
        depot: { type: "partiel", livrableId: "STR-BIBLIO", miseEnForme: null },
        texte: "## Bibliographie\nDupont, J. (2019). Titre. Éditeur.",
        profil,
      },
      vi.fn()
    );
    expect([...new Set(r.resultats.map((x) => x.regleId))].sort()).toEqual([
      "CIT-NORME",
      REGLE_PAGE,
      REGLE_CONTENU_PAGE,
    ]);
    expect(r.resultats.every((x) => x.livrableId === "STR-BIBLIO")).toBe(true);
  });
});

describe("pages créées par l'encadreur", () => {
  it("repère la page d'après son titre et y applique les options de langue", async () => {
    const texte = MEMOIRE.replace(
      "## Conclusion générale",
      "## Avant-propos\nJe remercie.\n## Conclusion générale"
    );
    const profil = profilAvec(["STR-INTRO", "LAN-NOUS"], {}, [{ titre: "Avant-propos" }]);
    const avant = profil.livrables.find((l) => l.nom === "Avant-propos")!;
    const r = await analyserDepot({ depot: depotComplet, texte, profil }, vi.fn());
    expect(r.sections.find((x) => x.livrableId === avant.id)?.trouvee).toBe(true);
    expect(
      r.resultats.find((x) => x.regleId === REGLE_PAGE && x.livrableId === avant.id)?.statut
    ).toBe("respectee");
    expect(
      r.resultats.find((x) => x.regleId === "LAN-NOUS" && x.livrableId === avant.id)?.statut
    ).toBe("non_respectee");
  });

  it("signale une page obligatoire introuvable", async () => {
    const profil = profilAvec(["STR-INTRO"], {}, [{ titre: "Avant-propos" }]);
    const r = await analyserDepot({ depot: depotComplet, texte: MEMOIRE, profil }, vi.fn());
    const avant = profil.livrables.find((l) => l.nom === "Avant-propos")!;
    expect(
      r.resultats.find((x) => x.regleId === REGLE_PAGE && x.livrableId === avant.id)
    ).toMatchObject({ statut: "non_respectee" });
  });
});

describe("confirmation des détections automatiques par l'IA", () => {
  const profil = profilAvec([
    "STR-INTRO",
    "STR-DEVELOPPEMENT",
    "STR-CONCLUSION",
    "LAN-NOUS",
    "PRE-FORMAT",
  ]);
  const depot = { ...depotComplet, miseEnForme: null };
  const nousDev = (r: Awaited<ReturnType<typeof analyserDepot>>) =>
    r.resultats.filter((x) => x.regleId === "LAN-NOUS" && x.livrableId === "STR-DEVELOPPEMENT");

  function iaAvecVerdict(confirme: boolean) {
    return vi.fn().mockImplementation(async (requete) => ({
      source: "gemini",
      modele: "test",
      evaluations: [],
      verdicts: requete.constats.map((c: { id: string }) => ({
        constatId: c.id,
        confirme,
        justification: confirme
          ? "Première personne dans le corps du texte."
          : "Le « je » figure dans une citation.",
      })),
    }));
  }

  it("transmet l'erreur avec son contexte, sans les mesures exactes", async () => {
    const appelIa = iaAvecVerdict(true);
    await analyserDepot({ depot, texte: MEMOIRE, profil }, appelIa);
    const { constats, regles } = appelIa.mock.calls[0][0];
    expect(sansContenu(regles)).toEqual([]);
    expect(constats).toHaveLength(1);
    expect(constats[0].contexte).toContain("Je propose une architecture");
    expect(constats[0].regle).toContain("nous");
  });

  it("marque l'erreur confirmée", async () => {
    const r = await analyserDepot({ depot, texte: MEMOIRE, profil }, iaAvecVerdict(true));
    expect(nousDev(r)).toMatchObject([{ statut: "non_respectee", confirmation: "confirmee_ia" }]);
  });

  it("écarte un faux positif : la règle devient respectée, avec la justification", async () => {
    const r = await analyserDepot({ depot, texte: MEMOIRE, profil }, iaAvecVerdict(false));
    const [resultat] = nousDev(r);
    expect(resultat.statut).toBe("respectee");
    expect(resultat.explication).toContain("dans une citation");
  });

  it("sans IA, conserve l'erreur en la signalant non confirmée", async () => {
    const r = await analyserDepot(
      { depot, texte: MEMOIRE, profil },
      vi.fn().mockResolvedValue(null)
    );
    expect(nousDev(r)).toMatchObject([{ statut: "non_respectee", confirmation: "non_confirmee" }]);
    expect(r.resultats.find((x) => x.regleId === "PRE-FORMAT")?.confirmation).toBeUndefined();
  });
});

describe("options créées par l'encadreur", () => {
  const avecOption = (portee: "partie" | "document", cible: string | null) => {
    const profil = profilAvec(["STR-INTRO", "STR-CONCLUSION"]);
    profil.regles = [
      {
        regleId: "r1",
        libelle: "Mon style",
        options: [
          {
            optionId: "o1",
            textes: { libelle: "Phrases courtes", description: "30 mots maximum." },
            personnelle: { portee, cible },
          },
        ],
      },
    ];
    return profil;
  };
  const respectee = vi.fn(async (requete) => ({
    source: "gemini" as const,
    modele: "test",
    evaluations: requete.regles.flatMap((r: { id: string; parties: string[] }) =>
      r.parties.map((p) => ({
        regleId: r.id,
        livrableId: p,
        statut: "respectee" as const,
        erreur: null,
        extrait: null,
        explication: null,
        recommandation: null,
      }))
    ),
    verdicts: [],
  }));

  it("sont envoyées à l'IA avec leur consigne, sur chaque page rédigée", async () => {
    respectee.mockClear();
    const r = await analyserDepot(
      { depot: depotComplet, texte: MEMOIRE, profil: avecOption("partie", null) },
      respectee
    );
    const [envoyee] = respectee.mock.calls[0][0].regles;
    expect(envoyee).toMatchObject({ id: "o1", consigne: "30 mots maximum." });
    expect(envoyee.parties).toEqual(expect.arrayContaining(["STR-INTRO", "STR-CONCLUSION"]));
    expect(r.resultats.find((x) => x.regleId === "o1")).toMatchObject({
      libelle: "Phrases courtes",
      regle: "Mon style",
      statut: "respectee",
    });
  });

  it("se limitent à la page choisie, et au document complet pour la cohérence d'ensemble", async () => {
    respectee.mockClear();
    await analyserDepot(
      { depot: depotComplet, texte: MEMOIRE, profil: avecOption("partie", "STR-INTRO") },
      respectee
    );
    expect(respectee.mock.calls[0][0].regles[0].parties).toEqual(["STR-INTRO"]);
    const partiel = { type: "partiel" as const, livrableId: "STR-INTRO", miseEnForme: null };
    const r = await analyserDepot(
      { depot: partiel, texte: "## Introduction\nTexte.", profil: avecOption("document", null) },
      respectee
    );
    expect(r.resultats.some((x) => x.regleId === "o1")).toBe(false);
  });

  it("restent « non évaluées » sans IA", async () => {
    const r = await analyserDepot(
      { depot: depotComplet, texte: MEMOIRE, profil: avecOption("partie", "STR-INTRO") },
      async () => null
    );
    expect(r.resultats.find((x) => x.regleId === "o1")?.statut).toBe("non_evaluee");
  });
});
