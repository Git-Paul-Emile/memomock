import { describe, expect, it, vi } from "vitest";

import { construireLivrables } from "@/lib/regles/profil";
import { LIVRABLE_DOCUMENT, type ProfilPedagogique } from "@/types";

import { MEMOIRE } from "./fixtures";
import { analyserDepot } from "./moteur";

function profilAvec(regleIds: string[], options: Record<string, string> = {}): ProfilPedagogique {
  const regles = regleIds.map((regleId) => ({ regleId, option: options[regleId] ?? null }));
  return {
    id: "p1",
    encadrantId: "e1",
    nom: "Master Info",
    niveau: "master",
    filiere: "Informatique",
    regles,
    livrables: construireLivrables(regles),
    createdAt: "",
    updatedAt: "",
  };
}

const depotComplet = { type: "complet" as const, livrableId: null, miseEnForme: null };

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
    expect(r.resultats.find((x) => x.regleId === "STR-CONCLUSION")).toMatchObject({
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
    expect(requete.regles.map((x: { id: string }) => x.id).sort()).toEqual([
      "LAN-ORTHOGRAPHE",
      "RIG-PROBLEMATIQUE",
    ]);
    expect(requete.parties.map((x: { livrableId: string }) => x.livrableId)).toContain("STR-INTRO");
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
      "CIT-NORME": "APA 7",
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
      "STR-BIBLIO",
    ]);
    expect(r.resultats.every((x) => x.livrableId === "STR-BIBLIO")).toBe(true);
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
    expect(regles).toEqual([]);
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
