import { beforeEach, describe, expect, it, vi } from "vitest";

import { profilDeTest } from "@/lib/analyse/fixtures";
import { avecStatutReel } from "@/lib/analyse/activite-analyse";
import type { ReponseAnalyse, RequeteAnalyse } from "@/lib/ia/contrats";
import { traiterRequete, type Base } from "@/lib/mock-db";
import type { Depot } from "@/types";

const appelIa = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ia/client", () => ({ analyserAvecIa: appelIa }));
vi.mock("@/lib/stockage-fichiers", () => ({
  enregistrerFichier: async () => undefined,
  supprimerFichier: async () => undefined,
}));
vi.mock("@/lib/analyse/extraction", () => ({
  MESSAGE_FORMAT: "Déposez votre fichier Word (.docx).",
  aExtensionDocx: (nom: string) => nom.endsWith(".docx"),
  aSignatureDocx: async () => true,
  extraireContenu: async () => ({ texte: "Texte déposé.", miseEnForme: null }),
}));

import { MAX_VERSIONS, deposer, relancerAnalyse } from "./depots";

const profil = profilDeTest(["STR-INTRO", "STR-CONCLUSION"]);
let base: Base;

const toutRespecte = async (q: RequeteAnalyse): Promise<ReponseAnalyse> => ({
  source: "gemini",
  modele: "test",
  verdicts: [],
  evaluations: q.regles.flatMap((r) =>
    r.parties.map((livrableId) => ({
      regleId: r.id,
      livrableId,
      statut: "respectee" as const,
      erreur: null,
      extrait: null,
      explication: null,
      recommandation: null,
    }))
  ),
});

const deposerPage = (livrableId: string) =>
  deposer({
    etudiantId: "s1",
    classeId: "c1",
    profil,
    fichier: new File(["x"], "page.docx"),
    type: "partiel",
    livrableId,
  });
const etat = (livrableId: string) =>
  base["etats-livrables"].find((e) => e.livrableId === livrableId)!;
const existe = (collection: string, id: unknown) => base[collection].some((x) => x.id === id);

beforeEach(() => {
  base = {
    profils: [profil as unknown as Record<string, unknown>],
    memoires: [{ id: "s1", etudiantId: "s1", theme: "Le suivi des mémoires", parties: [] }],
    depots: [],
    "contenus-depots": [],
    commentaires: [],
    analyses: [],
    "etats-livrables": [],
  };
  appelIa.mockReset().mockImplementation(toutRespecte);
  vi.stubGlobal("fetch", async (adresse: string, init?: RequestInit) => {
    const url = new URL(adresse, "http://localhost:4000");
    const r = traiterRequete(
      base,
      init?.method ?? "GET",
      url.pathname.split("/").filter(Boolean),
      url.searchParams,
      init?.body ? JSON.parse(String(init.body)) : null
    );
    return new Response(r.status === 204 ? null : JSON.stringify(r.corps), { status: r.status });
  });
});

describe("conservation des versions", () => {
  it("garde l'analyse affichée par le Kanban et supprime les autres anciennes versions", async () => {
    await deposerPage("STR-INTRO");
    const premiereConclusion = await deposerPage("STR-CONCLUSION");
    for (let i = 0; i < MAX_VERSIONS; i++) await deposerPage("STR-CONCLUSION");
    expect(existe("analyses", etat("STR-INTRO").analyseId)).toBe(true);
    expect(existe("depots", etat("STR-INTRO").depotId)).toBe(true);
    expect(existe("depots", premiereConclusion.id)).toBe(false);
    expect(base.depots).toHaveLength(MAX_VERSIONS + 1);
    // La date de la version supprimée reste connue, pour l'activité de l'étudiant.
    expect(base.memoires[0].anciensDepots).toEqual([
      {
        numero: 2,
        type: "partiel",
        livrableId: "STR-CONCLUSION",
        livrableIds: ["STR-CONCLUSION"],
        createdAt: premiereConclusion.createdAt,
      },
    ]);
  });
});

describe("relance d'une analyse", () => {
  it("complète un livrable resté incomplet, même après un dépôt sur une autre page", async () => {
    appelIa.mockResolvedValue(null);
    const intro = await deposerPage("STR-INTRO");
    expect(etat("STR-INTRO")).toMatchObject({ etat: "depose", incomplet: true });
    const ancienne = intro.analyseId;
    appelIa.mockImplementation(toutRespecte);
    await deposerPage("STR-CONCLUSION");
    await relancerAnalyse(intro.id);
    expect(etat("STR-INTRO")).toMatchObject({ etat: "conforme", incomplet: false });
    expect(existe("analyses", ancienne)).toBe(false);
  });

  it("ne remplace pas une analyse complète pendant une panne de l'IA", async () => {
    const depot = await deposerPage("STR-INTRO");
    appelIa.mockResolvedValue(null);
    await expect(relancerAnalyse(depot.id)).rejects.toThrow(/conservée/);
    expect(etat("STR-INTRO").etat).toBe("conforme");
    expect(base.depots[0]).toMatchObject({ statutAnalyse: "terminee", analyseId: depot.analyseId });
    expect(existe("analyses", depot.analyseId)).toBe(true);
  });

  it("refuse un ancien dépôt PDF et tout nouveau fichier qui n'est pas un .docx", async () => {
    const depot = await deposerPage("STR-INTRO");
    base.depots[0].format = "pdf";
    await expect(relancerAnalyse(depot.id)).rejects.toThrow(/Word/);
    await expect(
      deposer({
        etudiantId: "s1",
        classeId: "c1",
        profil,
        fichier: new File(["%PDF-1.7"], "memoire.pdf"),
        type: "complet",
        livrableId: null,
      })
    ).rejects.toThrow(/Word/);
    expect(base.depots).toHaveLength(1);
  });

  it("refuse une version remplacée", async () => {
    const v1 = await deposerPage("STR-INTRO");
    await deposerPage("STR-INTRO");
    await expect(relancerAnalyse(v1.id)).rejects.toThrow(/remplacée/);
  });

  it("débloque une analyse interrompue par la fermeture de l'onglet", async () => {
    const depot = await deposerPage("STR-INTRO");
    const ligne = base.depots[0];
    Object.assign(ligne, { statutAnalyse: "en_cours", analyseId: null });
    await expect(relancerAnalyse(depot.id)).rejects.toThrow(/déjà en cours/);
    ligne.analyseActiveLe = new Date(Date.now() - 10 * 60_000).toISOString();
    expect(avecStatutReel(ligne as unknown as Depot).statutAnalyse).toBe("interrompue");
    expect((await relancerAnalyse(depot.id)).statutAnalyse).toBe("terminee");
  });
});

it("une analyse terminée en retard n'écrase pas une version plus récente", async () => {
  let liberer = () => {};
  appelIa.mockImplementationOnce(async () => {
    await new Promise<void>((resolve) => (liberer = resolve));
    return null;
  });
  const lente = deposerPage("STR-INTRO");
  await vi.waitFor(() => expect(appelIa).toHaveBeenCalledTimes(1));
  const recente = await deposerPage("STR-INTRO");
  liberer();
  await lente;
  expect(etat("STR-INTRO")).toMatchObject({ etat: "conforme", depotId: recente.id });
});
