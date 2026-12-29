import { describe, expect, it } from "vitest";

import { PARTIES_RECONNUES } from "@/lib/pages/bibliotheque";

import { MEMOIRE } from "./fixtures";
import { chapitres, nettoyerTitre, segmenter } from "./segmentation";

const IDS = PARTIES_RECONNUES.map((p) => p.modele!);
const section = (id: string) => {
  const s = segmenter(MEMOIRE, IDS).find((x) => x.livrableId === id)!;
  return { ...s, texte: MEMOIRE.slice(s.debut, s.fin) };
};

describe("segmentation", () => {
  it("détecte la page de garde avant le premier titre", () => {
    const garde = section("STR-PAGE-GARDE");
    expect(garde.trouvee).toBe(true);
    expect(garde.texte).toContain("Année académique 2025-2026");
    expect(garde.texte).not.toContain("Dédicace");
  });

  it("couvre résumé et abstract, et isole la ligne des mots-clés", () => {
    expect(section("STR-RESUME").texte).toContain("This work proposes");
    expect(section("STR-MOTS-CLES").texte).toBe(
      "Mots-clés : suivi, mémoire, analyse, intelligence artificielle"
    );
  });

  it("ignore les lignes du sommaire et les conclusions de chapitre", () => {
    const intro = section("STR-INTRO");
    expect(intro.texte.startsWith("## Introduction générale")).toBe(true);
    const dev = section("STR-DEVELOPPEMENT");
    expect(dev.texte).toContain("Ce chapitre a présenté l'existant.");
    expect(dev.texte).toContain("Chapitre 2");
    expect(section("STR-CONCLUSION").texte).toContain("Nous avons conçu");
    expect(section("STR-CONCLUSION").texte).not.toContain("Ce chapitre a présenté");
  });

  it("repère bibliographie, annexes et listes ; signale une partie absente", () => {
    expect(section("STR-BIBLIO").texte).toContain("Dupont, J. (2019)");
    expect(section("STR-ANNEXES").trouvee).toBe(true);
    expect(section("STR-LISTES").texte).toContain("IA : Intelligence artificielle");
    expect(segmenter("## Introduction\nTexte.", ["STR-CONCLUSION"])[0].trouvee).toBe(false);
  });

  it("laisse au dernier chapitre sa propre conclusion", () => {
    const texte = (titreFinal: string) =>
      [
        "## Introduction générale",
        "Début.",
        "## Chapitre 1 : Cadre",
        "Texte.",
        "## Conclusion",
        "Fin du chapitre 1.",
        "## Chapitre 2 : Terrain",
        "Texte.",
        "## Conclusion",
        "Fin du chapitre 2.",
        `## ${titreFinal}`,
        "Bilan.",
        "## Annexes",
        "Annexe 1",
        "## Conclusion",
        "Fin de l'annexe.",
      ].join("\n");
    for (const titre of ["Conclusion générale", "Conclusion"]) {
      const t = texte(titre);
      const [corps, conclusion] = segmenter(t, ["STR-DEVELOPPEMENT", "STR-CONCLUSION"]);
      expect(t.slice(conclusion.debut, conclusion.fin)).toBe(`## ${titre}\nBilan.\n`);
      expect(t.slice(corps.debut, corps.fin)).toContain("Fin du chapitre 2.");
    }
  });

  it("compte les chapitres du développement", () => {
    expect(chapitres(MEMOIRE).map((c) => c.titre)).toEqual([
      "Chapitre 1 : État de l'art",
      "Chapitre 2 : Conception",
    ]);
  });

  it("retire marqueurs et numérotation des titres", () => {
    expect(nettoyerTitre("## 1.2 - Résumé")).toBe("Résumé");
    expect(nettoyerTitre("## II. Conclusion")).toBe("Conclusion");
    expect(nettoyerTitre("## 1.1 Contexte")).toBe("Contexte");
    expect(nettoyerTitre("## 1 Introduction générale")).toBe("Introduction générale");
    expect(nettoyerTitre("## I Introduction générale")).toBe("Introduction générale");
    expect(nettoyerTitre("## II.A.1 Contexte")).toBe("Contexte");
    // Sans marqueur de titre, un nombre peut commencer une phrase ; une lettre seule aussi.
    expect(nettoyerTitre("12 étudiants ont répondu")).toBe("12 étudiants ont répondu");
    expect(nettoyerTitre("## A propos du corpus")).toBe("A propos du corpus");
  });
});
