import { describe, expect, it, vi } from "vitest";

import { validerProfil } from "@/lib/regles/profil";
import { LIVRABLE_DOCUMENT, REGLE_CONTENU_PAGE, type Analyse, type MiseEnForme } from "@/types";

import { MEMOIRE, profilDeTest } from "./fixtures";
import { cartesKanban, etatsApresAnalyse } from "./kanban";
import { decouper, repartirEnLots } from "./lots";
import { analyserDepot, type AppelIa, type EntreeAnalyse } from "./moteur";

/** IA de test : tout est respecté, sauf ce que `juger` décide autrement. */
const ia = (
  juger: (
    regle: string,
    partie: string,
    texte: string
  ) => "respectee" | "non_respectee" | null = () => "respectee"
) =>
  vi.fn<AppelIa>(async (q) => ({
    source: "gemini",
    modele: "test",
    verdicts: [],
    evaluations: q.regles.flatMap((r) =>
      r.parties.flatMap((p) => {
        const statut = juger(r.id, p, q.parties.find((x) => x.livrableId === p)!.texte);
        return statut
          ? [
              {
                regleId: r.id,
                livrableId: p,
                statut,
                erreur: statut === "non_respectee" ? "Erreur" : null,
                extrait: null,
                explication: null,
                recommandation: null,
              },
            ]
          : [];
      })
    ),
  }));
const sansIa: AppelIa = async () => null;

async function etatsDe(
  profil: EntreeAnalyse["profil"],
  depot: EntreeAnalyse["depot"],
  texte: string,
  appel: AppelIa
) {
  const resultat = await analyserDepot({ depot, texte, profil }, appel);
  const analyse = { id: "a1", ...resultat } as Analyse;
  const etats = etatsApresAnalyse(profil, { id: "d1", etudiantId: "s1", ...depot }, analyse);
  const etat = (id: string) => {
    const e = etats.find((x) => x.livrableId === id);
    return e && [e.etat, e.incomplet];
  };
  return { resultat, etat };
}
const partiel = (livrableId: string, miseEnForme: MiseEnForme | null = null) => ({
  type: "partiel" as const,
  livrableId,
  miseEnForme,
});
const complet = { type: "complet" as const, livrableId: null, miseEnForme: null };

describe("vérification incomplète", () => {
  const profil = profilDeTest(["STR-CONCLUSION", "LAN-ORTHOGRAPHE"]);
  const texte = "## Conclusion générale\nTexte.";

  it("sans IA, le livrable reste « Déposé » et n'est jamais « Conforme »", async () => {
    const { etat } = await etatsDe(profil, partiel("STR-CONCLUSION"), texte, sansIa);
    expect(etat("STR-CONCLUSION")).toEqual(["depose", true]);
  });

  it("devient « Conforme » quand l'IA a tout évalué", async () => {
    const { etat } = await etatsDe(profil, partiel("STR-CONCLUSION"), texte, ia());
    expect(etat("STR-CONCLUSION")).toEqual(["conforme", false]);
  });

  it("une réponse partielle de l'IA ne suffit pas", async () => {
    const appel = ia((regle) => (regle === "LAN-ORTHOGRAPHE" ? null : "respectee"));
    const { etat } = await etatsDe(profil, partiel("STR-CONCLUSION"), texte, appel);
    expect(etat("STR-CONCLUSION")).toEqual(["depose", true]);
  });

  it("une règle impossible à mesurer dans le fichier ne bloque pas", async () => {
    const p = profilDeTest(["STR-CONCLUSION", "PRE-TITRES"]);
    const { resultat, etat } = await etatsDe(p, partiel("STR-CONCLUSION"), texte, ia());
    expect(resultat.resultats.find((r) => r.regleId === "PRE-TITRES")?.statut).toBe("non_evaluee");
    expect(etat("STR-CONCLUSION")).toEqual(["conforme", false]);
  });
});

describe("longs documents", () => {
  it("transmet tout le texte, en plusieurs requêtes", async () => {
    const profil = profilDeTest(["STR-DEVELOPPEMENT", "LAN-ORTHOGRAPHE"]);
    const corps = "Une phrase de texte normal.\n".repeat(10_000);
    const texte = `## Introduction générale\nDébut.\n## Chapitre 1\n${corps}FAUTE\n## Conclusion générale\nFin.`;
    const appel = ia((regle, _p, t) =>
      regle === "LAN-ORTHOGRAPHE" && t.includes("FAUTE") ? "non_respectee" : "respectee"
    );
    const { etat } = await etatsDe(profil, complet, texte, appel);
    const recu = appel.mock.calls.flatMap(([q]) => q.parties);
    const developpement = recu.filter((p) => p.livrableId === "STR-DEVELOPPEMENT");
    expect(developpement.map((p) => p.texte).join("")).toContain(corps);
    expect(developpement[0].nom).toMatch(/extrait 1 sur/);
    for (const [q] of appel.mock.calls)
      expect(q.parties.reduce((n, p) => n + p.texte.length, 0)).toBeLessThanOrEqual(150_000);
    // La faute, à la toute fin, était auparavant hors du texte transmis.
    expect(etat("STR-DEVELOPPEMENT")).toEqual(["a_revoir", false]);
  });

  it("une panne en cours de route laisse la vérification incomplète", async () => {
    const profil = profilDeTest(["STR-DEVELOPPEMENT", "LAN-ORTHOGRAPHE"]);
    const texte = "## Chapitre 1\n" + "Une phrase de texte normal.\n".repeat(10_000);
    const complete = ia();
    let appels = 0;
    const { etat } = await etatsDe(profil, partiel("STR-DEVELOPPEMENT"), texte, async (q) =>
      appels++ === 0 ? complete(q) : null
    );
    expect(etat("STR-DEVELOPPEMENT")).toEqual(["depose", true]);
  });

  it("découpe sans perte, même sans espace", () => {
    for (const t of ["a b\nc ".repeat(50), "x".repeat(95), "", "court"]) {
      const extraits = decouper(t, 20);
      expect(extraits.join("")).toBe(t);
      expect(extraits.every((e) => e.length <= 20)).toBe(true);
    }
  });

  it("ne place jamais deux extraits d'une partie dans un même lot", () => {
    const lots = repartirEnLots(
      new Map([
        ["A", "x".repeat(25)],
        ["B", "y".repeat(4)],
      ]),
      20
    );
    for (const lot of lots) expect(new Set(lot.map((m) => m.partieId)).size).toBe(lot.length);
    expect(lots.flat().reduce((n, m) => n + m.texte.length, 0)).toBe(29);
  });
});

describe("contenu de la page", () => {
  it("un texte hors sujet n'est pas « Conforme », même sans règle activée", async () => {
    const profil = profilDeTest(["STR-CONCLUSION"]);
    const appel = ia((regle) => (regle.startsWith("CONTENU:") ? "non_respectee" : "respectee"));
    const recette = "Recette du poulet nyembwe : faire revenir les oignons.";
    const { resultat, etat } = await etatsDe(profil, partiel("STR-CONCLUSION"), recette, appel);
    expect(etat("STR-CONCLUSION")).toEqual(["a_revoir", false]);
    expect(resultat.resultats.find((r) => r.regleId === REGLE_CONTENU_PAGE)?.libelle).toBe(
      "Contenu de la page"
    );
  });
});

describe("page de garde déposée seule", () => {
  const mef = {
    format: "docx",
    pages: 1,
    largeurPageMm: 210,
    hauteurPageMm: 297,
    margesCm: { haut: 2.5, bas: 2.5, gauche: 2.5, droite: 2.5, reliure: 1 },
    police: { nom: "Arial", tailleDominantePt: 20 },
    interligneDominant: 1,
    partJustifiee: 0,
    partRetraitPremiereLigne: 0,
    espacementApresDominantPt: 0,
    numerotationPages: false,
    partTitresStyles: null,
  } as MiseEnForme;
  const texte =
    "Université Cheikh Anta Diop de Dakar\nMémoire de Master\nAnnée académique 2026-2027";
  const options = ["PRE-FORMAT", "PRE-MARGES", "PRE-POLICE", "PRE-INTERLIGNE", "PRE-ALIGNEMENT"];
  options.push("PRE-ESPACEMENT", "PRE-RETRAIT", "PRE-PAGINATION", "LAN-SIGLES");
  const profil = profilDeTest(["STR-PAGE-GARDE", "STR-CONCLUSION", ...options]);

  it("n'est pas jugée comme du texte courant", async () => {
    const { resultat, etat } = await etatsDe(profil, partiel("STR-PAGE-GARDE", mef), texte, ia());
    expect(etat("STR-PAGE-GARDE")).toEqual(["conforme", false]);
    expect(resultat.resultats.map((r) => r.regleId)).toEqual(
      expect.arrayContaining(["PRE-FORMAT", "PRE-MARGES"])
    );
  });

  it("le texte courant reste contrôlé", async () => {
    const { etat } = await etatsDe(profil, partiel("STR-CONCLUSION", mef), "Conclusion", ia());
    expect(etat("STR-CONCLUSION")).toEqual(["a_revoir", false]);
  });
});

describe("option visant une page non sélectionnée", () => {
  it("page de la bibliothèque : le résultat compte dans « Ensemble du document »", async () => {
    const profil = profilDeTest(["STR-CONCLUSION", "RIG-PROBLEMATIQUE"]);
    expect(cartesKanban(profil, []).map((c) => c.livrable.id)).toContain(LIVRABLE_DOCUMENT);
    const appel = ia((regle) => (regle === "RIG-PROBLEMATIQUE" ? "non_respectee" : "respectee"));
    const { etat } = await etatsDe(profil, complet, MEMOIRE, appel);
    expect(etat(LIVRABLE_DOCUMENT)).toEqual(["a_revoir", false]);
  });

  it("page introuvable : l'option est signalée au lieu de disparaître", async () => {
    const profil = profilDeTest(["STR-CONCLUSION", "RIG-PROBLEMATIQUE"]);
    const { resultat } = await etatsDe(profil, complet, "## Conclusion générale\nFin.", ia());
    expect(resultat.resultats.find((r) => r.regleId === "RIG-PROBLEMATIQUE")).toMatchObject({
      statut: "non_respectee",
      livrableId: LIVRABLE_DOCUMENT,
    });
  });

  it("page créée par l'encadreur : refusée à l'enregistrement, signalée sinon", async () => {
    const profil = profilDeTest(["STR-CONCLUSION"]);
    profil.regles = [
      {
        regleId: "langue",
        options: [
          {
            optionId: "o1",
            textes: { libelle: "Ton", description: "Sobre." },
            personnelle: { portee: "partie", cible: "page-absente" },
          },
        ],
      },
    ];
    expect(validerProfil(profil)).toEqual([expect.stringContaining("« Ton »")]);
    const { resultat, etat } = await etatsDe(profil, complet, MEMOIRE, ia());
    expect(resultat.resultats.find((r) => r.regleId === "o1")?.statut).toBe("non_evaluee");
    expect(etat(LIVRABLE_DOCUMENT)).toEqual(["conforme", false]);
  });
});

describe("lieu de vérification choisi par l'encadreur", () => {
  const avecLieu = (optionId: string, lieu: "toutes" | string[]) => {
    const profil = profilDeTest([
      "STR-DEDICACES",
      "STR-INTRO",
      "STR-CONCLUSION",
      "STR-BIBLIO",
      optionId,
    ]);
    profil.regles[0].options[0].lieu = lieu;
    return profil;
  };
  const verifiees = async (profil: EntreeAnalyse["profil"], depot: EntreeAnalyse["depot"]) => {
    const { resultats } = await analyserDepot({ depot, texte: MEMOIRE, profil }, ia());
    const { optionId } = profil.regles[0].options[0];
    return resultats.filter((r) => r.regleId === optionId).map((r) => r.livrableId);
  };

  it("se limite aux pages précises, en dépôt complet comme partiel", async () => {
    const profil = avecLieu("LAN-ORTHOGRAPHE", ["STR-CONCLUSION"]);
    expect(await verifiees(profil, complet)).toEqual(["STR-CONCLUSION"]);
    expect(await verifiees(profil, partiel("STR-CONCLUSION"))).toEqual(["STR-CONCLUSION"]);
    expect(await verifiees(profil, partiel("STR-INTRO"))).toEqual([]);
  });

  it("peut couvrir une page inhabituelle pour l'option, ou toutes les pages", async () => {
    expect(await verifiees(avecLieu("LAN-ORTHOGRAPHE", ["STR-BIBLIO"]), complet)).toEqual([
      "STR-BIBLIO",
    ]);
    expect(await verifiees(avecLieu("LAN-ORTHOGRAPHE", "toutes"), complet)).toEqual([
      "STR-DEDICACES",
      "STR-INTRO",
      "STR-CONCLUSION",
      "STR-BIBLIO",
    ]);
  });

  it("n'interdit jamais « je » dans les dédicaces et remerciements", async () => {
    expect(await verifiees(avecLieu("LAN-NOUS", "toutes"), complet)).toEqual([
      "STR-INTRO",
      "STR-CONCLUSION",
      "STR-BIBLIO",
    ]);
  });
});
