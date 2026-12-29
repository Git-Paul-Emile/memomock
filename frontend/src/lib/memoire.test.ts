import { beforeEach, describe, expect, it, vi } from "vitest";

import { MEMOIRE, profilDeTest } from "@/lib/analyse/fixtures";
import {
  cartesKanban,
  peutDeposer,
  precisionCarte,
  type CarteKanban,
  progression,
} from "@/lib/analyse/kanban";
import { analyserDepot, type EntreeAnalyse } from "@/lib/analyse/moteur";
import { texteComparable } from "@/lib/analyse/parties-inchangees";
import type { ReponseAnalyse, RequeteAnalyse } from "@/lib/ia/contrats";
import { traiterRequete, type Base } from "@/lib/mock-db";
import { nomLivrable } from "@/lib/regles/profil";
import {
  LIVRABLE_DOCUMENT,
  REGLE_PAGE,
  type Analyse,
  type PlanCorps,
  type ProfilPedagogique,
} from "@/types";

const contenu = vi.hoisted(() => ({ texte: "" }));
const appelIaDepot = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ia/client", () => ({ analyserAvecIa: appelIaDepot }));
vi.mock("@/lib/stockage-fichiers", () => ({
  enregistrerFichier: async () => undefined,
  supprimerFichier: async () => undefined,
}));
vi.mock("@/lib/analyse/extraction", () => ({
  MESSAGE_FORMAT: "",
  aExtensionDocx: () => true,
  aSignatureDocx: async () => true,
  extraireContenu: async () => ({ texte: contenu.texte, miseEnForme: null }),
}));

import { deposer } from "./depots";
import {
  chapitresDuMemoire,
  enregistrerMemoire,
  erreursMemoire,
  profilDuMemoire,
  type SaisieMemoire,
} from "./memoire";

const chapitres = (...titres: string[]) => titres.map((titre, i) => ({ id: `ch${i + 1}`, titre }));
const avecPlan = (
  plan: PlanCorps | undefined,
  ids = ["STR-INTRO", "STR-DEVELOPPEMENT", "STR-CONCLUSION"]
): ProfilPedagogique => ({ ...profilDeTest(ids), plan });
const LIBRE: PlanCorps = { type: "libre", min: 2, max: 3 };
const saisie = (...titres: string[]): SaisieMemoire => ({
  theme: "Le suivi des mémoires",
  parties: chapitres(...titres),
});

describe("thème et plan", () => {
  it("exige un thème, et un nombre de chapitres dans les limites", () => {
    const profil = avecPlan(LIBRE);
    expect(erreursMemoire(profil, null)).toHaveLength(2);
    expect(erreursMemoire(profil, saisie("État de l'art", "Conception"))).toEqual([]);
    expect(erreursMemoire(profil, { ...saisie("A1", "B1"), theme: "  " })[0]).toMatch(/thème/);
    expect(erreursMemoire(profil, saisie("Conception"))).toEqual([
      "Plan : 2 à 3 chapitres attendus, 1 défini.",
    ]);
    expect(erreursMemoire(profil, saisie("A1", "B1", "C1", "D1"))[0]).toMatch(/4 définis/);
    expect(erreursMemoire(profil, saisie("Conception", "conception"))[0]).toMatch(/même titre/);
    expect(erreursMemoire(profil, saisie("Conception", ""))[0]).toMatch(/chapitre 2/);
  });

  it("ne demande que le thème en plan imposé, ou sans plan", () => {
    const impose = avecPlan({ type: "impose", parties: chapitres("Cadre", "Résultats") });
    expect(erreursMemoire(impose, { theme: "Sujet", parties: [] })).toEqual([]);
    expect(erreursMemoire(avecPlan(undefined), { theme: "Sujet", parties: [] })).toEqual([]);
    expect(chapitresDuMemoire(impose, null).map((c) => c.titre)).toEqual(["Cadre", "Résultats"]);
  });

  it("remplace le corps du texte par les chapitres, dans l'ordre et sans doublon", () => {
    const profil = profilDuMemoire(avecPlan(LIBRE), saisie("État de l'art", "Conception"));
    expect(profil.livrables.map((l) => [l.id, l.ordre, l.chapitre])).toEqual([
      ["STR-INTRO", 0, undefined],
      ["ch1", 1, 1],
      ["ch2", 2, 2],
      ["STR-CONCLUSION", 3, undefined],
    ]);
    expect(profil.livrables[1].obligatoire).toBe(true);
    expect(profilDuMemoire(profil, saisie("État de l'art", "Conception"))).toEqual(profil);
    expect(nomLivrable(profil, "ch2")).toBe("Chapitre 2 : Conception");
    expect(nomLivrable(profil, "STR-DEVELOPPEMENT")).toMatch(/Développement/);
    expect(nomLivrable(profil, "ancien")).toBe("Chapitre retiré du plan");
    // Pas encore de chapitre : le corps reste un seul livrable.
    const sans = avecPlan(LIBRE);
    expect(profilDuMemoire(sans, null)).toBe(sans);
  });
});

describe("analyse par chapitre", () => {
  const OPTIONS = ["LAN-ORTHOGRAPHE", "LAN-NOUS", "CIT-DIRECTES", "RIG-EQUILIBRE", "RIG-PLAN"];
  const profil = profilDuMemoire(
    avecPlan(LIBRE, ["STR-INTRO", "STR-DEVELOPPEMENT", "STR-CONCLUSION", ...OPTIONS]),
    saisie("État de l'art", "Conception")
  );
  const complet: EntreeAnalyse["depot"] = {
    type: "complet",
    livrableId: null,
    miseEnForme: null,
  };
  const ia = async (q: RequeteAnalyse): Promise<ReponseAnalyse> => ({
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
  const analyser = (depot: EntreeAnalyse["depot"], texte = MEMOIRE, p = profil) =>
    analyserDepot({ depot, texte, profil: p }, ia);
  const lieux = (r: Awaited<ReturnType<typeof analyser>>, regleId: string) => [
    ...new Set(r.resultats.filter((x) => x.regleId === regleId).map((x) => x.livrableId)),
  ];

  it("applique à un chapitre déposé seul les options du corps du texte", async () => {
    const r = await analyser({ ...complet, type: "partiel", livrableId: "ch2" });
    for (const id of ["LAN-ORTHOGRAPHE", "LAN-NOUS", "CIT-DIRECTES", "PAGE-CONTENU"])
      expect(lieux(r, id)).toEqual(["ch2"]);
    // Sans objet sur un seul chapitre.
    for (const id of ["RIG-EQUILIBRE", "RIG-PLAN"]) expect(lieux(r, id)).toEqual([]);
  });

  it("donne à l'IA le thème et le plan, et juge le sujet là où il doit se retrouver", async () => {
    const recues: RequeteAnalyse[] = [];
    const appelIa = async (q: RequeteAnalyse) => {
      recues.push(q);
      return ia(q);
    };
    const p = profilDuMemoire(
      avecPlan(LIBRE, ["STR-PAGE-GARDE", "STR-INTRO", "STR-DEVELOPPEMENT", "STR-BIBLIO"]),
      saisie("État de l'art", "Conception")
    );
    const theme = "Le suivi des mémoires";
    await analyserDepot({ depot: complet, texte: MEMOIRE, profil: p, theme }, appelIa);
    expect(recues[0]).toMatchObject({ theme, plan: ["État de l'art", "Conception"] });
    const critere = (id: string) =>
      recues[0].regles.find((r) => r.id === `CONTENU:${id}`)!.critere.includes(theme);
    expect(["STR-INTRO", "ch1", "ch2"].map(critere)).toEqual([true, true, true]);
    expect(["STR-PAGE-GARDE", "STR-BIBLIO"].map(critere)).toEqual([false, false]);
    // Ancien étudiant sans thème : l'analyse fonctionne comme avant.
    await analyserDepot({ depot: complet, texte: MEMOIRE, profil: p }, appelIa);
    expect(recues[1].theme).toBeNull();
    expect(JSON.stringify(recues[1].regles)).not.toContain("thème du mémoire");
  });

  it("signale un chapitre presque vide", async () => {
    const depot = { ...complet, type: "partiel" as const, livrableId: "ch1" };
    const r = await analyser(depot, "Quelques mots.");
    expect(r.resultats.find((x) => x.regleId === REGLE_PAGE)?.erreur).toMatch(
      /Ce chapitre ne compte que 2 mot/
    );
  });

  it("retrouve chaque chapitre par son titre dans un document complet", async () => {
    const r = await analyser(complet);
    const texte = (id: string) => {
      const s = r.sections.find((x) => x.livrableId === id)!;
      return s.trouvee ? MEMOIRE.slice(s.debut, s.fin) : null;
    };
    expect(texte("ch1")).toContain("Selon Diallo");
    expect(texte("ch1")).toContain("Ce chapitre a présenté l'existant.");
    expect(texte("ch1")).not.toContain("architecture en couches");
    expect(texte("ch2")).toContain("architecture en couches");
    expect(texte("ch2")).not.toContain("Nous avons conçu");
    expect(texte("STR-INTRO")).not.toContain("Selon Diallo");
    // Le résumé, hors de ce profil, est rattaché à l'ensemble du document.
    expect(lieux(r, "LAN-ORTHOGRAPHE").filter((id) => id !== LIVRABLE_DOCUMENT)).toEqual([
      "STR-INTRO",
      "ch1",
      "ch2",
      "STR-CONCLUSION",
    ]);
    expect(lieux(r, "RIG-EQUILIBRE")).toEqual([LIVRABLE_DOCUMENT]);
  });

  const remplacer = (...paires: [string, string][]) =>
    paires.reduce((t, [a, b]) => t.replace(a, b), MEMOIRE);
  const TITRE1 = "## Chapitre 1 : État de l'art";
  const TITRE2 = "## Chapitre 2 : Conception";
  const erreurPage = (r: Awaited<ReturnType<typeof analyser>>, id: string) =>
    r.resultats.find(
      (x) => x.regleId === REGLE_PAGE && x.livrableId === id && x.statut === "non_respectee"
    )?.erreur;
  const trouvee = (r: Awaited<ReturnType<typeof analyser>>, id: string) =>
    r.sections.find((s) => s.livrableId === id)?.trouvee;

  it("reconnaît un titre sans le mot « Chapitre », et signale un chapitre introuvable", async () => {
    const r = await analyser(
      complet,
      remplacer([TITRE1, "## 1. ÉTAT DE L'ART"], [TITRE2, "## Autre chose"])
    );
    expect([trouvee(r, "ch1"), trouvee(r, "ch2")]).toEqual([true, false]);
    expect(erreurPage(r, "ch2")).toBe("Chapitre « Conception » introuvable dans le document.");
  });

  it("reconnaît un chapitre par son numéro et signale l'écart de titre avec le plan", async () => {
    for (const titre of ["## Chapitre 2 : La solution", "## CHAPITRE II - La solution"]) {
      const texte = remplacer([TITRE2, titre]);
      const r = await analyser(complet, texte);
      const s = r.sections.find((x) => x.livrableId === "ch2")!;
      expect(texte.slice(s.debut, s.fin)).toContain("architecture en couches");
      expect(erreurPage(r, "ch2")).toBe("Le titre du chapitre 2 n'est pas celui de votre plan.");
      expect(erreurPage(r, "ch1")).not.toMatch(/titre/);
    }
  });

  it("ne devine pas quand le numéro est ambigu", async () => {
    // Des parties qui regroupent des chapitres : « Partie II » n'est pas le chapitre 2.
    const parties = await analyser(
      complet,
      remplacer([TITRE1, `## Partie II : Terrain\n${TITRE1}`], [TITRE2, "## Autre chose"])
    );
    expect(trouvee(parties, "ch2")).toBe(false);
    // Deux « Chapitre 2 » dont aucun ne porte le titre attendu.
    const doubles = await analyser(
      complet,
      remplacer([TITRE2, "## Chapitre 2 : Un\nTexte.\n## Chapitre 2 : Deux"])
    );
    expect(trouvee(doubles, "ch2")).toBe(false);
  });

  it("compare la longueur des chapitres du plan, même sans le mot « Chapitre »", async () => {
    const texte = remplacer(
      [TITRE1, "## État de l'art"],
      [TITRE2, `## Conception\n${"Un long développement. ".repeat(200)}`]
    );
    const r = await analyser(complet, texte);
    const equilibre = r.resultats.find((x) => x.regleId === "RIG-EQUILIBRE")!;
    expect(equilibre.statut).toBe("non_respectee");
    expect(equilibre.erreur).toMatch(/« Conception » est \d+ fois plus long que « État de l'art »/);
  });

  it("termine le Kanban par « Ensemble du document »", () => {
    expect(cartesKanban(profil, []).at(-1)?.livrable.id).toBe(LIVRABLE_DOCUMENT);
  });
});

describe("carte d'un livrable", () => {
  const [livrable] = profilDuMemoire(avecPlan(LIBRE), saisie("Cadre", "Résultats")).livrables;
  const carte = (c: Partial<CarteKanban>): CarteKanban => ({
    livrable,
    etat: "a_deposer",
    incomplet: false,
    commentaires: 0,
    depotId: null,
    analyseId: null,
    updatedAt: null,
    ...c,
  });
  const enCours = { statutAnalyse: "en_cours" as const };
  const terminee = { statutAnalyse: "terminee" as const };

  it("explique l'état du livrable", () => {
    const erreur = {
      regleId: "X",
      livrableId: livrable.id,
      statut: "non_respectee" as const,
      source: "gemini" as const,
    };
    const resultats = [erreur, erreur, { ...erreur, livrableId: "autre" }];
    expect(precisionCarte(carte({}), undefined, undefined)).toBeNull();
    expect(precisionCarte(carte({ analyseId: "a" }), terminee, undefined)).toMatch(/Introuvable/);
    expect(precisionCarte(carte({ etat: "depose" }), enCours, undefined)).toBe("Analyse en cours");
    expect(precisionCarte(carte({ etat: "depose", incomplet: true }), terminee, undefined)).toBe(
      "Vérification incomplète"
    );
    expect(precisionCarte(carte({ etat: "a_revoir" }), terminee, { resultats })).toBe(
      "2 points à corriger"
    );
    expect(precisionCarte(carte({ etat: "conforme" }), terminee, { resultats: [] })).toBeNull();
  });

  it("ne propose pas de dépôt si tout est conforme ou pendant une analyse", () => {
    expect(peutDeposer(carte({}), undefined)).toBe(true);
    expect(peutDeposer(carte({ etat: "a_revoir" }), terminee)).toBe(true);
    expect(peutDeposer(carte({ etat: "conforme" }), terminee)).toBe(false);
    expect(peutDeposer(carte({ etat: "depose" }), enCours)).toBe(false);
  });
});

describe("mémoire enregistré", () => {
  let base: Base;
  const profil = avecPlan(LIBRE);
  const etats = () => base["etats-livrables"].map((e) => e.livrableId).sort();
  const deposerPartie = (livrableId: string) =>
    deposer({
      etudiantId: "s1",
      classeId: "c1",
      profil,
      fichier: new File(["x"], "chapitre.docx"),
      type: "partiel",
      livrableId,
    });

  beforeEach(() => {
    appelIaDepot.mockReset().mockResolvedValue(null);
    contenu.texte = "Un texte de chapitre assez long. ".repeat(20);
    base = {
      profils: [profil as unknown as Record<string, unknown>],
      memoires: [],
      depots: [],
      "contenus-depots": [],
      commentaires: [],
      analyses: [],
      "etats-livrables": [],
    };
    vi.stubGlobal("fetch", async (adresse: string, init?: RequestInit) => {
      // Comme json-server, l'API ne date pas les éléments : la date doit venir de l'application.
      if (init?.method === "POST") expect(JSON.parse(String(init.body)).createdAt).toBeTruthy();
      const url = new URL(adresse, "http://localhost:4000");
      const r = traiterRequete(
        base,
        init?.method ?? "GET",
        url.pathname.split("/").filter(Boolean).map(decodeURIComponent),
        url.searchParams,
        init?.body ? JSON.parse(String(init.body)) : null
      );
      return new Response(r.status === 204 ? null : JSON.stringify(r.corps), { status: r.status });
    });
  });

  it("refuse un dépôt tant que le thème et le plan manquent", async () => {
    await expect(deposerPartie("STR-INTRO")).rejects.toThrow(/thème/);
    expect(base.depots).toEqual([]);
  });

  it("un seul mémoire par étudiant, titres nettoyés", async () => {
    await enregistrerMemoire("s1", profil, saisie("Chapitre 1 : Cadre", "Résultats"));
    await enregistrerMemoire("s1", profil, { ...saisie("Cadre", "Résultats"), theme: " Autre  x" });
    expect(base.memoires).toHaveLength(1);
    expect(base.memoires[0]).toMatchObject({ id: "s1", theme: "Autre x" });
    expect(chapitresDuMemoire(profil, base.memoires[0] as never)[0].titre).toBe("Cadre");
    await expect(enregistrerMemoire("s1", profil, saisie("Cadre"))).rejects.toThrow(/attendus/);
  });

  it("met à jour l'état du chapitre après le dépôt de sa correction", async () => {
    await enregistrerMemoire("s1", profil, saisie("Cadre", "Résultats"));
    contenu.texte = "À compléter.";
    await deposerPartie("ch1");
    expect(base["etats-livrables"][0]).toMatchObject({ livrableId: "ch1", etat: "a_revoir" });
    contenu.texte = "Un texte de chapitre assez long. ".repeat(20);
    const v2 = await deposerPartie("ch1");
    // Sans IA, la vérification reste incomplète : jamais « Conforme » à tort.
    expect(base["etats-livrables"]).toHaveLength(1);
    expect(base["etats-livrables"][0]).toMatchObject({ etat: "depose", depotId: v2.id });
    expect(base.depots).toHaveLength(2);
  });

  it("dépose un chapitre, garde son état s'il est renommé ou déplacé, et l'oublie s'il est retiré", async () => {
    const [a, b, c] = chapitres("Cadre", "Méthode", "Résultats");
    const theme = "Sujet";
    await enregistrerMemoire("s1", profil, { theme, parties: [a, b, c] });
    await deposerPartie("STR-INTRO");
    const depot = await deposerPartie(b.id);
    expect(depot).toMatchObject({ livrableId: b.id, statutAnalyse: "terminee" });
    expect(depot.parties).toEqual([a, b, c]);
    expect(depot.createdAt).toMatch(/^\d{4}-/);
    expect(etats()).toEqual(["STR-INTRO", "ch2"]);

    await enregistrerMemoire("s1", profil, { theme, parties: [{ ...b, titre: "Enquête" }, a, c] });
    expect(etats()).toEqual(["STR-INTRO", "ch2"]);

    await enregistrerMemoire("s1", profil, { theme, parties: [a, c] });
    expect(etats()).toEqual(["STR-INTRO"]);
    // La version reste dans l'historique, mais ce chapitre ne peut plus être déposé.
    expect(base.depots).toHaveLength(2);
    await expect(deposerPartie(b.id)).rejects.toThrow(/Sélectionnez le livrable/);
  });

  describe("du document complet au mémoire terminé", () => {
    const profilIa = avecPlan(LIBRE, [
      "STR-INTRO",
      "STR-DEVELOPPEMENT",
      "STR-CONCLUSION",
      "LAN-ORTHOGRAPHE",
    ]);
    const TEXTES = {
      "STR-INTRO": `Notre sujet et son contexte. ${"Une phrase utile. ".repeat(20)}`,
      ch1: `Le cadre de cette étude. ${"Un argument clair. ".repeat(20)}`,
      ch2: `Les résultats obtenus. ${"Une mesure précise. ".repeat(20)}`,
      "STR-CONCLUSION": `Le bilan du travail. ${"Une réponse nette. ".repeat(20)}`,
    };
    const reunir = (t: typeof TEXTES) =>
      [
        `## Introduction générale\n${t["STR-INTRO"]}`,
        `## Chapitre 1 : Cadre\n${t.ch1}`,
        `## Chapitre 2 : Résultats\n${t.ch2}`,
        `## Conclusion générale\n${t["STR-CONCLUSION"]}`,
      ].join("\n");
    const fautifs = new Set<string>();
    const reponseIa = async (q: RequeteAnalyse): Promise<ReponseAnalyse> => ({
      source: "gemini",
      modele: "test",
      verdicts: [],
      evaluations: q.regles.flatMap((r) =>
        r.parties.map((livrableId) => {
          const faute = r.id === "LAN-ORTHOGRAPHE" && fautifs.has(livrableId);
          return {
            regleId: r.id,
            livrableId,
            statut: faute ? ("non_respectee" as const) : ("respectee" as const),
            erreur: faute ? "Faute d'accord." : null,
            extrait: null,
            explication: null,
            recommandation: null,
          };
        })
      ),
    });
    const deposerTexte = (texte: string, livrableId: string | null) => {
      contenu.texte = texte;
      return deposer({
        etudiantId: "s1",
        classeId: "c1",
        profil: profilIa,
        fichier: new File(["x"], "memoire.docx"),
        type: livrableId ? "partiel" : "complet",
        livrableId,
      });
    };
    const avancement = () =>
      progression(
        profilDuMemoire(profilIa, base.memoires[0] as never),
        base["etats-livrables"] as never
      );
    const partiesLues = () => [
      ...new Set(
        appelIaDepot.mock.calls.flatMap(([q]) =>
          (q as RequeteAnalyse).parties.map((p) => p.livrableId)
        )
      ),
    ];
    const deposerParties = async () => {
      for (const [id, texte] of Object.entries(TEXTES)) await deposerTexte(texte, id);
    };

    beforeEach(async () => {
      fautifs.clear();
      appelIaDepot.mockImplementation(reponseIa);
      base.profils = [profilIa as unknown as Record<string, unknown>];
      await enregistrerMemoire("s1", profilIa, saisie("Cadre", "Résultats"));
    });

    it("passe à « Terminé » après le document complet, puis l'annule si un dépôt est à revoir", async () => {
      await deposerParties();
      expect(avancement()).toMatchObject({ pourcentage: 80, resteDocument: true, termine: false });
      await deposerTexte(reunir(TEXTES), null);
      expect(avancement()).toMatchObject({ pourcentage: 100, resteDocument: false, termine: true });
      fautifs.add("ch2");
      await deposerTexte(`${TEXTES.ch2} Une phrase ajoutés.`, "ch2");
      expect(avancement()).toMatchObject({ termine: false, aRevoir: 1 });
      fautifs.clear();
      await deposerTexte(`${TEXTES.ch2} Une phrase ajoutée.`, "ch2");
      // Le document complet contient encore l'ancien chapitre : il est à redéposer.
      expect(avancement()).toMatchObject({ termine: false, resteDocument: true });
      await deposerTexte(reunir({ ...TEXTES, ch2: `${TEXTES.ch2} Une phrase ajoutée.` }), null);
      expect(avancement().termine).toBe(true);
    });

    it("ne fait pas relire à l'IA les parties inchangées, et garde leur état même sans IA", async () => {
      fautifs.add("ch1");
      await deposerParties();
      const modifie = { ...TEXTES, ch2: `${TEXTES.ch2} Un paragraphe de plus.` };
      appelIaDepot.mockClear();
      await deposerTexte(reunir(modifie), null);
      expect(partiesLues()).toEqual(["ch2"]);
      const etat = (id: string) => base["etats-livrables"].find((e) => e.livrableId === id)!.etat;
      expect(["STR-INTRO", "ch1", "ch2"].map(etat)).toEqual(["conforme", "a_revoir", "conforme"]);
      const analyse = base.analyses.at(-1) as unknown as Analyse;
      expect(
        analyse.resultats.find((r) => r.livrableId === "ch1" && r.repris && r.erreur)?.erreur
      ).toBe("Faute d'accord.");

      // Deuxième dépôt identique, IA en panne : rien n'est perdu.
      appelIaDepot.mockReset().mockResolvedValue(null);
      await deposerTexte(reunir(modifie), null);
      expect(["STR-INTRO", "ch1", "ch2"].map(etat)).toEqual(["conforme", "a_revoir", "conforme"]);
    });

    it("rejuge le sujet, et lui seul, quand le thème a changé", async () => {
      await deposerParties();
      await enregistrerMemoire("s1", profilIa, {
        ...saisie("Cadre", "Résultats"),
        theme: "Un autre sujet",
      });
      appelIaDepot.mockClear();
      await deposerTexte(reunir(TEXTES), null);
      const regles = new Set(
        appelIaDepot.mock.calls.flatMap(([q]) => (q as RequeteAnalyse).regles.map((r) => r.id))
      );
      expect([...regles].every((id) => id.startsWith("CONTENU:"))).toBe(true);
      expect(regles.size).toBe(4);
    });

    it("réévalue une partie dont la vérification était restée incomplète", async () => {
      appelIaDepot.mockResolvedValue(null);
      await deposerParties();
      appelIaDepot.mockReset().mockImplementation(reponseIa);
      await deposerTexte(reunir(TEXTES), null);
      expect(partiesLues().sort()).toEqual(["STR-CONCLUSION", "STR-INTRO", "ch1", "ch2"]);
      expect(avancement().termine).toBe(true);
    });
  });
});

describe("texte inchangé", () => {
  it("ignore le titre de la partie, les numéros et les espaces, mais pas une virgule", () => {
    const seul = "## Chapitre 2 : Résultats\n\n## 1.1 Mesures\nUn  texte, précis.";
    const reuni = "## 2. RÉSULTATS\n## 2.1 Mesures\nUn texte, précis.\n\n";
    expect(texteComparable(seul)).toBe(texteComparable(reuni));
    expect(texteComparable(seul)).not.toBe(texteComparable(reuni.replace(",", "")));
  });
});
