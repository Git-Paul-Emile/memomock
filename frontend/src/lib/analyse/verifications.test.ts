import { describe, expect, it } from "vitest";

import { PARTIES_RECONNUES } from "@/lib/pages/bibliotheque";
import { optionParId } from "@/lib/regles/bibliotheque";
import { parametresEffectifs } from "@/lib/regles/consignes";
import type { MiseEnForme } from "@/types";

import { MEMOIRE } from "./fixtures";
import { segmenter } from "./segmentation";
import {
  extraitAutour,
  verifierRegle,
  verifierSansIa,
  type EntreeVerification,
  type Verdict,
} from "./verifications";

const sections = segmenter(
  MEMOIRE,
  PARTIES_RECONNUES.map((p) => p.modele!)
);
const partie = (id: string) => {
  const s = sections.find((x) => x.livrableId === id)!;
  return MEMOIRE.slice(s.debut, s.fin);
};

const MISE_EN_FORME: MiseEnForme = {
  format: "docx",
  pages: 75,
  largeurPageMm: 210,
  hauteurPageMm: 297,
  margesCm: { haut: 2.5, bas: 2.5, gauche: 2.5, droite: 2.5, reliure: 1 },
  police: { nom: "Times New Roman", tailleDominantePt: 12 },
  interligneDominant: 1.5,
  partJustifiee: 0.95,
  partRetraitPremiereLigne: 0.9,
  espacementApresDominantPt: 6,
  numerotationPages: true,
  partTitresStyles: 1,
};

/** Vérifie une option avec ses valeurs par défaut, complétées par `autres.parametres`. */
function verifier(
  regleId: string,
  extraitCible: string,
  autres: Partial<EntreeVerification> = {}
): Verdict {
  const option = optionParId(regleId);
  const { parametres, ...reste } = autres;
  return verifierRegle({
    regleId,
    parametres: option ? parametresEffectifs(option, parametres, autres.niveau ?? "master") : {},
    extraitCible,
    texteComplet: MEMOIRE,
    sections,
    miseEnForme: MISE_EN_FORME,
    niveau: "master",
    complet: true,
    ...reste,
  });
}

const erreurs = (v: Verdict) =>
  v.statut === "non_respectee" ? v.constats.map((c) => c.erreur) : [];

describe("vérifications de présentation", () => {
  it("valide une mise en forme conforme", () => {
    for (const id of [
      "PRE-FORMAT",
      "PRE-POLICE",
      "PRE-INTERLIGNE",
      "PRE-ALIGNEMENT",
      "PRE-MARGES",
      "PRE-RETRAIT",
      "PRE-PAGINATION",
      "PRE-VOLUME",
    ]) {
      expect(verifier(id, MEMOIRE).statut, id).toBe("respectee");
    }
  });

  it("détecte police, interligne et marges non conformes", () => {
    const mf = {
      ...MISE_EN_FORME,
      police: { nom: "Calibri", tailleDominantePt: 11 },
      interligneDominant: 1.15,
      margesCm: { haut: 2.5, bas: 2.5, gauche: 2, droite: 2.5, reliure: 0 },
    };
    expect(erreurs(verifier("PRE-POLICE", MEMOIRE, { miseEnForme: mf }))).toHaveLength(2);
    expect(erreurs(verifier("PRE-INTERLIGNE", MEMOIRE, { miseEnForme: mf }))[0]).toContain("1,15");
    expect(erreurs(verifier("PRE-MARGES", MEMOIRE, { miseEnForme: mf }))[0]).toContain("reliure");
  });

  it("ne devine pas une information absente du fichier", () => {
    const sansPolice = { ...MISE_EN_FORME, police: null };
    expect(verifier("PRE-POLICE", MEMOIRE, { miseEnForme: sansPolice }).statut).toBe("non_evaluee");
    expect(verifier("PRE-FORMAT", MEMOIRE, { miseEnForme: sansPolice }).statut).toBe("respectee");
  });

  it("détecte un saut dans la numérotation des figures et les sources manquantes", () => {
    expect(erreurs(verifier("PRE-FIGURES", MEMOIRE))[0]).toContain("figure 3 au lieu de 2");
    expect(erreurs(verifier("CIT-SOURCES-FIGURES", MEMOIRE))).toEqual([
      "Figure 3 sans mention de source.",
    ]);
  });

  it("contrôle figures et volume même sans mise en forme lisible", () => {
    expect(verifier("PRE-FIGURES", MEMOIRE, { miseEnForme: null }).statut).toBe("non_respectee");
    expect(verifier("PRE-VOLUME", MEMOIRE, { miseEnForme: null }).statut).toBe("non_respectee");
    expect(verifier("PRE-MARGES", MEMOIRE, { miseEnForme: null }).statut).toBe("non_evaluee");
  });

  it("reconnaît une police sous ses autres noms", () => {
    const mf = (nom: string) => ({ ...MISE_EN_FORME, police: { nom, tailleDominantePt: 12 } });
    expect(verifier("PRE-POLICE", MEMOIRE, { miseEnForme: mf("TimesNewRomanPSMT") }).statut).toBe(
      "respectee"
    );
    // Seule la police choisie par l'encadreur (ou un équivalent métrique) est acceptée.
    expect(verifier("PRE-POLICE", MEMOIRE, { miseEnForme: mf("Arial MT") }).statut).toBe(
      "non_respectee"
    );
    expect(
      verifier("PRE-POLICE", MEMOIRE, {
        miseEnForme: mf("Arial MT"),
        parametres: { police: "Arial" },
      }).statut
    ).toBe("respectee");
    expect(
      verifier("PRE-POLICE", MEMOIRE, {
        miseEnForme: mf("LiberationSerif"),
      }).statut
    ).toBe("respectee");
  });

  it("contrôle la police des titres par niveau", () => {
    const titre = (niveau: number, police: string, taillePt: number) => ({
      niveau,
      police,
      taillePt,
      nombre: 2,
      exemple: "Chapitre 1",
    });
    const titres = (...t: ReturnType<typeof titre>[]) =>
      verifier("PRE-POLICE-TITRES", MEMOIRE, { miseEnForme: { ...MISE_EN_FORME, titres: t } });
    expect(titres(titre(1, "Times New Roman", 16), titre(2, "Times New Roman", 14)).statut).toBe(
      "respectee"
    );
    const faux = titres(titre(1, "Times New Roman", 16), titre(2, "Arial", 14));
    expect(faux.statut === "non_respectee" && faux.constats[0].erreur).toBe(
      "2 titres de niveau 2 en Arial, 14 pt au lieu de Times New Roman, 14 pt."
    );
    expect(titres().statut).toBe("non_evaluee");
  });

  describe("hiérarchie des titres", () => {
    const TEXTE = "## 1. Contexte\n## 1.1 Enjeux\n## 1.1.1 Détail\n## 2. Méthode\nTexte.";
    const plan = (...niveaux: number[]) =>
      niveaux.map((niveau, i) => ({ niveau, titre: `Titre n° ${i + 1}` }));
    const controler = (
      mf: Partial<MiseEnForme>,
      autres: Partial<EntreeVerification> = {},
      texte = TEXTE
    ) => verifier("PRE-TITRES", texte, { miseEnForme: { ...MISE_EN_FORME, ...mf }, ...autres });

    it("accepte une hiérarchie continue, y compris le retour à un niveau supérieur", () => {
      expect(controler({ plan: plan(1, 2, 3, 1, 2) }).statut).toBe("respectee");
    });

    it("signale chaque saut de niveau", () => {
      const verdict = controler({ plan: plan(1, 3, 2, 1, 3) });
      expect(erreurs(verdict)).toEqual([
        "Saut de niveau : un titre de niveau 3 suit directement un titre de niveau 1.",
        "Saut de niveau : un titre de niveau 3 suit directement un titre de niveau 1.",
      ]);
      expect(verdict.statut === "non_respectee" && verdict.constats[0].extrait).toBe("Titre n° 2");
    });

    it("reconnaît les numérotations composées", () => {
      const texte = "## I. Un\n## I.1 Deux\n## I.1.a Trois\n## II. Quatre";
      for (const [numerotation, statut] of [
        ["romaine", "respectee"],
        ["indifferente", "respectee"],
        ["decimale", "non_respectee"],
      ])
        expect(controler({}, { parametres: { numerotation } }, texte).statut).toBe(statut);
      const decimal = { parametres: { numerotation: "decimale" } };
      expect(controler({}, decimal).statut).toBe("respectee");
    });

    it("exige un premier titre de niveau 1, sauf pour une partie déposée seule", () => {
      expect(erreurs(controler({ plan: plan(2, 3) }))[0]).toContain("au lieu de 1");
      expect(controler({ plan: plan(2, 3) }, { complet: false }).statut).toBe("respectee");
    });

    it("signale un document ou un développement sans aucun titre, pas une courte page", () => {
      const sans = { partTitresStyles: null, plan: [] };
      const seule = (livrableId: string) => ({
        complet: false,
        sections: [{ livrableId, trouvee: true, debut: 0, fin: 6, titre: null }],
      });
      expect(erreurs(controler(sans, {}, "Texte."))).toEqual([
        "Aucun titre repéré dans le document.",
      ]);
      expect(controler(sans, seule("STR-DEVELOPPEMENT"), "Texte.").statut).toBe("non_respectee");
      expect(controler(sans, seule("STR-CONCLUSION"), "Texte.").statut).toBe("respectee");
    });
  });

  it("applique les valeurs choisies par l'encadreur", () => {
    expect(verifier("PRE-INTERLIGNE", MEMOIRE, { parametres: { interligne: "1.15" } }).statut).toBe(
      "non_respectee"
    );
    expect(
      verifier("PRE-ALIGNEMENT", MEMOIRE, { parametres: { alignement: "gauche" } }).statut
    ).toBe("non_respectee");
    const retrait = { ...MISE_EN_FORME, retraitDominantCm: 1.25 };
    expect(
      verifier("PRE-RETRAIT", MEMOIRE, { miseEnForme: retrait, parametres: { retrait: "1.25" } })
        .statut
    ).toBe("respectee");
    expect(
      verifier("PRE-RETRAIT", MEMOIRE, { miseEnForme: retrait, parametres: { retrait: "2" } })
        .statut
    ).toBe("non_respectee");
    const enTete = { ...MISE_EN_FORME, positionNumerotation: "entete" as const };
    expect(
      verifier("PRE-PAGINATION", MEMOIRE, { miseEnForme: enTete, parametres: { position: "pied" } })
        .statut
    ).toBe("non_respectee");
    expect(
      verifier("PRE-PAGINATION", MEMOIRE, {
        miseEnForme: enTete,
        parametres: { position: "indifferent" },
      }).statut
    ).toBe("respectee");
  });

  it("estime le volume quand le nombre de pages est inconnu", () => {
    const v = verifier("PRE-VOLUME", MEMOIRE, { miseEnForme: { ...MISE_EN_FORME, pages: null } });
    expect(erreurs(v)[0]).toContain("estimation");
  });

  it("n'utilise pas un nombre de pages invraisemblable, et tolère un écart sur une estimation", () => {
    const volume = (mots: number, pages: number) =>
      verifier("PRE-VOLUME", "mot ".repeat(mots), {
        texteComplet: "mot ".repeat(mots),
        miseEnForme: { ...MISE_EN_FORME, pages },
        parametres: { min: "60", max: "120" },
      });
    expect(volume(21_000, 1).statut).toBe("respectee"); // 70 pages estimées
    expect(volume(16_500, 1).statut).toBe("respectee"); // 55 pages estimées
    expect(erreurs(volume(9_000, 1))[0]).toContain("30 pages (estimation");
    expect(erreurs(volume(16_500, 55))[0]).toMatch(/^55 pages, hors/); // nombre fiable : exact
  });
});

describe("vérifications de structure", () => {
  it("contrôle résumé, mots-clés, développement et bibliographie", () => {
    expect(verifier("STR-RESUME", partie("STR-RESUME")).statut).toBe("respectee");
    expect(verifier("STR-MOTS-CLES", partie("STR-MOTS-CLES")).statut).toBe("respectee");
    expect(erreurs(verifier("STR-MOTS-CLES", "Mots-clés : suivi"))[0]).toContain("1 mot");
    expect(verifier("STR-DEVELOPPEMENT", partie("STR-DEVELOPPEMENT")).statut).toBe("respectee");
    expect(verifier("STR-PAGE-GARDE", "Mémoire de Master").statut).toBe("non_respectee");
  });
});

describe("vérifications de langue", () => {
  it("relève la première personne du singulier avec un extrait localisable", () => {
    const v = verifier("LAN-NOUS", partie("STR-DEVELOPPEMENT"));
    expect(v.statut).toBe("non_respectee");
    if (v.statut === "non_respectee") {
      expect(v.constats[0].erreur).toContain("« Je »");
      expect(MEMOIRE).toContain(v.constats[0].extrait!);
    }
  });

  it("ignore la première personne à l'intérieur d'une citation", () => {
    expect(
      verifier("LAN-NOUS", "Il écrit « je pense donc je suis » (Descartes, 1637).").statut
    ).toBe("respectee");
  });

  it("repère les sigles non définis mais accepte ceux de la liste des sigles", () => {
    const v = erreurs(verifier("LAN-SIGLES", MEMOIRE));
    expect(v).toContain("Sigle « LMS » non défini.");
    expect(v).not.toContain("Sigle « IA » non défini.");
  });

  it("contrôle la typographie française", () => {
    expect(erreurs(verifier("LAN-TYPO", "Voici la question: pourquoi?"))).toHaveLength(2);
    expect(
      verifier("LAN-TYPO", "Voici la question : pourquoi ? Voir https://exemple.org").statut
    ).toBe("respectee");
  });
});

describe("vérifications des citations", () => {
  it("exige une référence après une citation directe", () => {
    expect(
      verifier(
        "CIT-DIRECTES",
        "Il affirme « la recherche avance lentement mais sûrement » sans source."
      ).statut
    ).toBe("non_respectee");
    expect(
      verifier(
        "CIT-DIRECTES",
        "Il affirme « la recherche avance lentement mais sûrement » (Dupont, 2019, p. 4)."
      ).statut
    ).toBe("respectee");
  });

  it("vérifie la correspondance texte / bibliographie", () => {
    expect(verifier("CIT-CORRESPONDANCE", MEMOIRE).statut).toBe("respectee");
    const absent = MEMOIRE.replace("Selon Dupont (2019)", "Selon Durand (2020)");
    const s2 = segmenter(absent, ["STR-BIBLIO"]);
    expect(
      erreurs(verifier("CIT-CORRESPONDANCE", absent, { texteComplet: absent, sections: s2 }))[0]
    ).toContain("Durand");
  });

  it("vérifie la norme choisie et les années", () => {
    const biblio = partie("STR-BIBLIO");
    expect(verifier("CIT-NORME", biblio, { parametres: { norme: "APA 7" } }).statut).toBe(
      "respectee"
    );
    expect(
      verifier(
        "CIT-NORME",
        "## Bibliographie\nDUPONT, Jean. Titre du livre. Paris : Éditeur, 2019.",
        { parametres: { norme: "APA 7" } }
      ).statut
    ).toBe("non_respectee");
    expect(
      verifier(
        "CIT-NORME",
        "## Bibliographie\nDUPONT, Jean. Titre du livre. Paris : Éditeur, 2019.",
        { parametres: { norme: "ISO 690" } }
      ).statut
    ).toBe("respectee");
    expect(
      verifier("CIT-NORME", "## Bibliographie\nDupont, J. (2019). Titre du livre. Éditeur.", {
        parametres: { norme: "APA 7" },
      }).statut
    ).toBe("respectee");
    expect(
      verifier("CIT-NORME", "## Bibliographie\n[1] J. Dupont, « Titre », Revue, 2019.", {
        parametres: { norme: "IEEE" },
      }).statut
    ).toBe("respectee");
    expect(erreurs(verifier("CIT-INFOS-BIBLIO", biblio))).toEqual([
      "Référence sans année de publication.",
    ]);
  });
});

describe("repli sans IA", () => {
  it("ne conclut à une erreur que si l'élément est absent", () => {
    expect(verifierSansIa("RIG-HYPOTHESES", partie("STR-INTRO")).statut).toBe("non_evaluee");
    expect(verifierSansIa("RIG-HYPOTHESES", "Introduction sans rien.").statut).toBe(
      "non_respectee"
    );
    expect(verifierSansIa("LAN-ORTHOGRAPHE", "Texte").statut).toBe("non_evaluee");
    expect(verifierSansIa("LAN-TON", "C'est génial !").statut).toBe("non_respectee");
  });
});

describe("extraitAutour", () => {
  it("renvoie un extrait verbatim, sans couper de mot ni déborder de la ligne", () => {
    const texte =
      "Première ligne.\nUn texte assez long où se trouve le mot cible au milieu de la phrase.\nAutre ligne.";
    const extrait = extraitAutour(texte, texte.indexOf("cible"), 5, 15);
    expect(texte).toContain(extrait);
    expect(extrait).toContain("cible");
    expect(extrait).not.toContain("\n");
  });
});
