import { describe, expect, it } from "vitest";

import { mesurerPdf, nomPolicePdf, type LignePdf, type PagePdf } from "./pdf-mesures";

const PT_PAR_CM = 72 / 2.54;
const A4 = { largeur: 595.28, hauteur: 841.89 };

/**
 * Page synthétique : texte justifié entre marges données, paragraphes de 5 lignes dont la
 * première est en retrait, interligne donné, police et taille données.
 */
function page(options: {
  gauche?: number;
  droite?: number;
  haut?: number;
  bas?: number;
  interligne?: number;
  taille?: number;
  justifie?: boolean;
  retrait?: number;
  police?: string;
}): PagePdf {
  const {
    gauche = 3.5,
    droite = 2.5,
    haut = 2.5,
    bas = 2.5,
    interligne = 1.5,
    taille = 12,
    justifie = true,
    retrait = 1.25,
    police = "ABCDEF+TimesNewRomanPSMT",
  } = options;
  const x0 = gauche * PT_PAR_CM;
  const largeurTexte = A4.largeur - x0 - droite * PT_PAR_CM;
  const pas = taille * 1.15 * interligne;
  const lignes: LignePdf[] = [];
  let y = A4.hauteur - haut * PT_PAR_CM - 0.75 * taille;
  let i = 0;
  while (y - 0.22 * taille >= bas * PT_PAR_CM - 0.01) {
    const position = i % 5;
    const enRetrait = position === 0 ? retrait * PT_PAR_CM : 0;
    const derniere = position === 4;
    const largeur = derniere
      ? largeurTexte * 0.4
      : justifie
        ? largeurTexte - enRetrait
        : largeurTexte * (0.8 + 0.03 * (i % 4)) - enRetrait;
    lignes.push({
      x: x0 + enRetrait,
      y,
      largeur,
      taille,
      police,
      texte: derniere ? "fin." : "Texte du corps assez long pour être compté.",
    });
    y -= pas;
    i += 1;
  }
  // Numéro de page dans la marge basse : ignoré par la mesure.
  lignes.push({ x: A4.largeur / 2, y: 30, largeur: 6, taille: 10, police, texte: "12" });
  return { ...A4, lignes };
}

const garde: PagePdf = {
  ...A4,
  lignes: [
    { x: 200, y: 600, largeur: 200, taille: 24, police: "Arial", texte: "Titre du mémoire" },
  ],
};

describe("mesurerPdf", () => {
  it("retrouve marges, police, taille, interligne, justification et retrait d'une mise en page conforme", () => {
    const m = mesurerPdf([garde, page({}), page({}), page({})]);
    expect(m.police).toEqual({ nom: "Times New Roman", tailleDominantePt: 12 });
    expect(m.margesCm?.gauche).toBeCloseTo(3.5, 1);
    expect(m.margesCm?.droite).toBeCloseTo(2.5, 1);
    expect(m.margesCm?.haut).toBeCloseTo(2.5, 1);
    expect(Math.abs((m.margesCm?.bas ?? 0) - 2.5)).toBeLessThan(0.6);
    expect(m.interligneDominant).toBeCloseTo(1.5, 1);
    expect(m.partJustifiee).toBeGreaterThanOrEqual(0.9);
    expect(m.partRetraitPremiereLigne).toBe(1);
    expect(m.espacementApresDominantPt).toBe(0);
  });

  it("détecte une mise en page non conforme", () => {
    const pages = [
      garde,
      ...[1, 2, 3].map(() =>
        page({
          gauche: 2,
          interligne: 1,
          taille: 11,
          justifie: false,
          retrait: 0,
          police: "Calibri",
        })
      ),
    ];
    const m = mesurerPdf(pages);
    expect(m.police).toEqual({ nom: "Calibri", tailleDominantePt: 11 });
    expect(m.margesCm?.gauche).toBeCloseTo(2, 1);
    expect(m.interligneDominant).toBeCloseTo(1, 1);
    expect(m.partJustifiee).toBeLessThan(0.5);
    expect(m.partRetraitPremiereLigne).toBe(0);
  });

  it("ne mesure rien sur un PDF sans texte", () => {
    expect(mesurerPdf([{ ...A4, lignes: [] }]).margesCm).toBeNull();
  });
});

describe("nomPolicePdf", () => {
  it("nettoie les noms de police internes", () => {
    expect(nomPolicePdf("ABCDEF+TimesNewRomanPSMT")).toBe("Times New Roman");
    expect(nomPolicePdf("ArialMT")).toBe("Arial");
    expect(nomPolicePdf("Calibri,Regular")).toBe("Calibri");
    expect(nomPolicePdf(null)).toBeNull();
  });
});
