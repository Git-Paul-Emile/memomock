// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const genererJson = vi.fn();
vi.mock("@/lib/ia/gemini.server", () => ({
  genererJson: (...args: unknown[]) => genererJson(...args),
  iaConfiguree: () => true,
  IaIndisponibleError: class extends Error {},
}));

import { POST } from "./route";

const requete = {
  niveau: "master",
  filiere: "Informatique",
  theme: "Le suivi des mémoires",
  plan: ["État de l'art", "Conception"],
  type: "complet",
  parties: [
    {
      livrableId: "STR-INTRO",
      nom: "Introduction",
      texte: "Notre problématique est claire. Je pense que oui.",
    },
  ],
  regles: [
    {
      id: "RIG-PROBLEMATIQUE",
      libelle: "Problématique",
      critere: "Énoncée",
      consigne: "Formulez la problématique dans l'introduction générale.",
      parties: ["STR-INTRO"],
    },
  ],
  constats: [
    {
      id: "c1",
      regle: "Nous de modestie",
      erreur: "Emploi de « je »",
      extrait: "Je pense",
      contexte: "… Je pense que oui.",
    },
  ],
};

function appel(corps: unknown, authentifie = true) {
  return POST(
    new NextRequest("http://localhost/api/ia/analyse", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authentifie ? { Authorization: "Bearer mock-token-x" } : {}),
      },
      body: JSON.stringify(corps),
    })
  );
}

describe("POST /api/ia/analyse", () => {
  beforeEach(() => genererJson.mockReset());

  it("exige une session", async () => {
    expect((await appel(requete, false)).status).toBe(401);
  });

  it("refuse une requête sans règle ni constat", async () => {
    expect((await appel({ ...requete, regles: [], constats: [] })).status).toBe(400);
  });

  it("transmet le thème et les chapitres comme des données, pas comme des instructions", async () => {
    genererJson.mockResolvedValue({ resultat: { evaluations: [], verdicts: [] }, modele: "m" });
    expect((await appel(requete)).status).toBe(200);
    const [prompt, , options] = genererJson.mock.calls[0];
    expect(prompt).toContain('"theme": "Le suivi des mémoires"');
    expect(prompt).toContain("État de l'art");
    expect(options.systeme).toMatch(/thème et du plan/);
    expect((await appel({ ...requete, theme: null, plan: [] })).status).toBe(200);
    expect((await appel({ ...requete, theme: "x".repeat(301) })).status).toBe(400);
  });

  it("filtre les évaluations et verdicts inconnus, et les extraits introuvables", async () => {
    genererJson.mockResolvedValue({
      modele: "gemini-test",
      resultat: {
        evaluations: [
          {
            regleId: "RIG-PROBLEMATIQUE",
            livrableId: "STR-INTRO",
            statut: "non_respectee",
            erreur: "Floue",
            extrait: "texte inventé",
            explication: "x",
            recommandation: "y",
          },
          {
            regleId: "INCONNUE",
            livrableId: "STR-INTRO",
            statut: "respectee",
            erreur: "",
            extrait: "",
            explication: "",
            recommandation: "",
          },
        ],
        verdicts: [
          {
            constatId: "c1",
            confirme: false,
            justification: "Expression figée dans une citation.",
          },
          { constatId: "c1", confirme: true, justification: "doublon ignoré" },
          { constatId: "c9", confirme: true, justification: "inconnu" },
        ],
      },
    });
    const reponse = await appel(requete);
    expect(reponse.status).toBe(200);
    const corps = await reponse.json();
    expect(corps.evaluations).toHaveLength(1);
    expect(corps.evaluations[0].extrait).toBeNull();
    expect(corps.verdicts).toEqual([
      { constatId: "c1", confirme: false, justification: "Expression figée dans une citation." },
    ]);
    // Le prompt transmet bien les constats au modèle.
    expect(genererJson.mock.calls[0][0]).toContain("CONSTATS À CONFIRMER");
  });

  it("accepte une requête ne contenant que des constats", async () => {
    genererJson.mockResolvedValue({ modele: "m", resultat: { evaluations: [], verdicts: [] } });
    expect((await appel({ ...requete, parties: [], regles: [] })).status).toBe(200);
  });
});
