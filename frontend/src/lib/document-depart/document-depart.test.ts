import JSZip from "jszip";
import { describe, expect, it } from "vitest";

import { extraireContenu } from "@/lib/analyse/extraction";
import { profilDeTest } from "@/lib/analyse/fixtures";
import { analyserDepot, type EntreeAnalyse } from "@/lib/analyse/moteur";
import { PAGES_PAR_DEFAUT } from "@/lib/pages/bibliotheque";
import { OPTIONS } from "@/lib/regles/bibliotheque";
import { avecChapitres } from "@/lib/regles/profil";
import { REGLE_PAGE } from "@/types";

import { consignesOubliees } from "./consignes";
import { contenuDocument, profilExemple } from "./contenu";
import { DECOR_VIDE, rangeeImages } from "./decor";
import { DRAPEAU } from "./drapeau";
import {
  GARDE_VIDE,
  MODELES_GARDE,
  anneeAcademique,
  erreursGarde,
  lignesGarde,
  textesGarde,
} from "./page-garde";
import { creerDocx, fichiersDocx, nomDeFichier } from "./word";

const CHAPITRES = [
  { id: "c1", titre: "État de l'art" },
  { id: "c2", titre: "Résultats & discussion" },
];
const PRESENTATION = OPTIONS.filter(
  (o) => o.id.startsWith("PRE-") && o.verification === "automatique"
);
const profilComplet = (parametres: Record<string, Record<string, string>> = {}) =>
  avecChapitres(
    profilDeTest(
      [
        ...PAGES_PAR_DEFAUT.map((p) => p.modele),
        "STR-DEVELOPPEMENT",
        ...PRESENTATION.map((o) => o.id),
        "RIG-PROBLEMATIQUE",
      ],
      parametres,
      [{ titre: "Avis du jury" }]
    ),
    CHAPITRES
  );
const garde = {
  modele: "classique" as const,
  etablissement: "Université <Cheikh> & Diop",
  departement: "",
  formateur: "Mme Diop",
  annee: "2026-2027",
};
const identite = {
  auteur: "Modou Fall",
  theme: "Le bail commercial",
  niveau: "master" as const,
  filiere: "Droit",
};
const profilDefaut = profilComplet();
type Profil = typeof profilDefaut;

async function lire(profil: Profil, livrableId: string | null = null) {
  const blob = await creerDocx({
    profil,
    plan: contenuDocument(profil, livrableId),
    garde,
    identite,
  });
  return extraireContenu(new File([await blob.arrayBuffer()], "depart.docx"));
}

/** Analyse du document tel que l'étudiant le reçoit, sans IA. */
async function analyser(profil: Profil, livrableId: string | null = null) {
  const { texte, miseEnForme } = await lire(profil, livrableId);
  const depot = { type: livrableId ? "partiel" : "complet", livrableId, miseEnForme };
  const { resultats } = await analyserDepot(
    { depot, texte, profil } as unknown as EntreeAnalyse,
    async () => null
  );
  return { texte, resultats };
}

describe("document de départ", () => {
  // Valeurs éloignées des valeurs par défaut, pour chaque paramètre de présentation.
  const AUTRES = Object.fromEntries(
    PRESENTATION.map((o) => [
      o.id,
      Object.fromEntries((o.parametres ?? []).map((p) => [p.cle, p.choix.at(-1)!.valeur])),
    ])
  );

  it.each([
    ["par défaut", {}],
    ["avec d'autres valeurs", AUTRES],
    [
      "numérotation décimale, numéro en haut",
      { "PRE-TITRES": { numerotation: "decimale" }, "PRE-PAGINATION": { position: "entete" } },
    ],
    ["numérotation romaine", { "PRE-TITRES": { numerotation: "romaine" } }],
  ])("respecte la mise en page de son propre profil (%s)", async (_, parametres) => {
    const { resultats } = await analyser(profilComplet(parametres));
    const presentation = resultats.filter((r) => r.regleId.startsWith("PRE-"));
    expect(presentation.length).toBeGreaterThan(10);
    // Le volume ne peut pas être atteint par un document à remplir.
    const fautes = presentation.filter(
      (r) => r.statut === "non_respectee" && r.regleId !== "PRE-VOLUME"
    );
    expect(fautes.map((r) => r.erreur)).toEqual([]);
    const nonMesurees = presentation.filter((r) => r.statut === "non_evaluee");
    expect(nonMesurees.map((r) => r.regleId)).toEqual([]);
  });

  it("contient chaque page et chaque chapitre, et signale les consignes à remplacer", async () => {
    const { texte, resultats } = await analyser(profilDefaut);
    const pages = resultats.filter((r) => r.regleId === REGLE_PAGE);
    expect(pages.filter((r) => r.erreur?.includes("introuvable"))).toEqual([]);
    expect(pages.filter((r) => r.statut === "respectee").map((r) => r.livrableId)).toEqual([
      "STR-PAGE-GARDE",
    ]);
    expect(pages.filter((r) => r.erreur?.includes("du document de départ"))).toHaveLength(
      profilDefaut.livrables.length - 1
    );
    expect(texte).toContain("Université <Cheikh> & Diop");
    expect(texte).toContain("## Chapitre 1 : État de l'art");
    expect(texte).toContain("## Chapitre 2 : Résultats & discussion");
    expect(texte).toContain("[À respecter : Problématique formulée explicitement");
  });

  it("crée une partie seule, avec le bon numéro de chapitre", async () => {
    const { texte } = await lire(profilDefaut, "c2");
    expect(texte.split("\n")[0]).toBe("## Chapitre 2 : Résultats & discussion");
    expect(texte).not.toContain("Cheikh");
    const { texte: pageDeGarde } = await lire(profilDefaut, "STR-PAGE-GARDE");
    expect(pageDeGarde).toContain("Présenté par : Modou Fall");
    expect(consignesOubliees(pageDeGarde)).toEqual([]);
  });

  it("montre à l'encadreur un exemple, que le plan soit libre ou imposé", () => {
    const base = profilDeTest(["STR-INTRO", "STR-DEVELOPPEMENT"]);
    const chapitres = (plan: Profil["plan"]) =>
      contenuDocument(profilExemple({ ...base, plan })).blocs.flatMap((b) =>
        b.type === "titre" && b.chapitre ? [b.texte] : []
      );
    expect(chapitres({ type: "libre", min: 2, max: 5 })).toHaveLength(2);
    expect(chapitres({ type: "impose", parties: CHAPITRES })).toEqual(
      CHAPITRES.map((c) => c.titre)
    );
    // Profil sans plan : un seul chapitre, au titre à écrire.
    expect(chapitres(undefined)).toEqual(["[À écrire : titre du chapitre]"]);
  });

  it("produit un XML bien formé, même avec des caractères interdits", () => {
    const fichiers = fichiersDocx({
      profil: profilDefaut,
      plan: contenuDocument(profilDefaut),
      garde: { ...garde, formateur: "Dr \u0007 <b>&\"'" },
      identite,
    });
    for (const [chemin, xml] of Object.entries(fichiers)) {
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      expect(doc.getElementsByTagName("parsererror"), chemin).toHaveLength(0);
    }
  });
});

describe("page de garde", () => {
  it("ajoute l'en-tête officiel seulement s'il est demandé", () => {
    for (const m of MODELES_GARDE) {
      expect(lignesGarde(m, {})).toBe(m.lignes);
      const lignes = lignesGarde(m, { ...garde, enTete: true });
      expect(lignes.slice(0, 4).map((l) => l.champ)).toEqual([
        "republique",
        "devise",
        "ministere",
        "etablissement",
      ]);
    }
    expect(textesGarde(garde, identite).republique).toBe("");
    const textes = textesGarde({ ...garde, enTete: true, ministere: " " }, identite);
    expect(textes).toMatchObject({ republique: "République du Sénégal", ministere: "" });
  });

  it("affiche tous les champs dans chaque modèle", () => {
    for (const m of MODELES_GARDE)
      expect(new Set(m.lignes.map((l) => l.champ)).size, m.nom).toBe(8);
    expect(textesGarde(garde, { ...identite, niveau: "doctorat" }).nature).toBe(
      "Thèse de doctorat"
    );
  });

  it("propose l'année académique et demande ce qui manque", () => {
    expect(anneeAcademique(new Date(2026, 7, 31))).toBe("2025-2026");
    expect(anneeAcademique(new Date(2026, 8, 1))).toBe("2026-2027");
    expect(Object.keys(erreursGarde(GARDE_VIDE))).toEqual(["etablissement", "formateur", "annee"]);
    expect(erreursGarde(garde)).toEqual({});
  });

  it("donne un nom de fichier sans accents ni ponctuation", () => {
    expect(nomDeFichier("Chapitre 1 : État de l'art")).toBe("chapitre-1-etat-de-l-art.docx");
  });
});

describe("images et décorations", () => {
  const logo = { donnees: DRAPEAU.donnees, largeur: 400, hauteur: 100 };
  const [classique, sobre] = MODELES_GARDE;

  it("place les images à gauche, au centre et à droite, et les garde dans leurs limites", () => {
    expect(rangeeImages(DECOR_VIDE, classique)).toEqual([]);
    const cases = rangeeImages({ ...DECOR_VIDE, logoGauche: logo, drapeau: true }, classique);
    expect(cases.map((c) => [c.alignement, c.image?.id])).toEqual([
      ["left", "logoGauche"],
      ["center", "drapeau"],
      ["right", undefined],
    ]);
    // Logo large : c'est la largeur qui limite, sans le déformer.
    expect(cases[0].image).toMatchObject({ largeur: 130, hauteur: 32.5 });
    // Une image seule suit l'alignement du modèle.
    for (const m of [classique, sobre])
      expect(rangeeImages({ ...DECOR_VIDE, logoDroite: logo }, m)).toMatchObject([
        { alignement: m.lignes[0].alignement, image: { id: "logoDroite" } },
      ]);
  });

  it("ignore une image illisible", () => {
    const image = { ...logo, donnees: "data:image/svg+xml;base64,AAAA" };
    expect(rangeeImages({ ...DECOR_VIDE, logoGauche: image }, classique)).toEqual([]);
  });

  it("garde la même hauteur de page avec l'en-tête et les images", () => {
    const hauteur = (lignes: { avant: number; taille: number }[]) =>
      lignes.reduce((n, l) => n + l.avant + l.taille * 1.2, 0);
    for (const m of MODELES_GARDE)
      expect(hauteur(lignesGarde(m, { enTete: true }, true)) + 62, m.nom).toBeLessThan(
        hauteur(m.lignes) + 40
      );
  });

  it("met les images, le cadre et la couleur dans le fichier Word", async () => {
    const decor = {
      ...DECOR_VIDE,
      logoGauche: logo,
      drapeau: true,
      cadre: "double" as const,
      couleurCadre: "00693E",
      couleurFilets: "C2185B",
    };
    const plan = contenuDocument(profilDefaut);
    const demande = { profil: profilDefaut, plan, garde, decor, identite };
    const zip = await JSZip.loadAsync(await (await creerDocx(demande)).arrayBuffer());
    const xml = await zip.file("word/document.xml")!.async("string");
    const liens = await zip.file("word/_rels/document.xml.rels")!.async("string");
    for (const [, id] of xml.matchAll(/r:embed="([^"]+)"/g)) {
      const cible = new RegExp(`Id="${id}"[^>]*Target="([^"]+)"`).exec(liens)![1];
      expect((await zip.file(`word/${cible}`)!.async("uint8array")).slice(1, 4)).toEqual(
        new Uint8Array([0x50, 0x4e, 0x47])
      );
    }
    expect(xml.match(/r:embed=/g)).toHaveLength(2);
    expect(xml).toMatch(/<w:pgBorders [^>]*><w:top w:val="double"[^>]*00693E/);
    // Seule la première section, celle de la page de garde, a un cadre ; la suivante est numérotée.
    const [premiere, suite] = xml.split("</w:sectPr>");
    expect(premiere).toContain("w:pgBorders");
    expect(premiere).toMatch(/<w:pBdr><w:top [^>]*C2185B/);
    expect(premiere).not.toContain("footerReference");
    expect(suite).not.toContain("w:pgBorders");
    expect(suite).toContain("footerReference");
    // La page de garde seule tient en une section, sans page blanche après elle.
    const seule = fichiersDocx({
      ...demande,
      plan: contenuDocument(profilDefaut, "STR-PAGE-GARDE"),
    });
    expect(seule["word/document.xml"].match(/<w:sectPr>/g)).toHaveLength(1);
    // Le texte lu à l'analyse est le même qu'avant : les images ne le changent pas.
    const texte = async (d: Parameters<typeof creerDocx>[0]) =>
      (await extraireContenu(new File([await (await creerDocx(d)).arrayBuffer()], "a.docx"))).texte;
    expect(await texte(demande)).toBe(await texte({ ...demande, decor: undefined }));
    // Un chapitre seul n'a ni images ni cadre.
    const chapitre = fichiersDocx({ ...demande, plan: contenuDocument(profilDefaut, "c1") });
    expect(chapitre["word/document.xml"]).not.toMatch(/pgBorders|w:drawing/);
  });
});
