/**
 * Images et décorations de la page de garde. Comme pour le texte, une seule description sert à
 * l'aperçu à l'écran et au fichier Word. Fonctions pures.
 */

import type { CadrePage, DecorGarde, ImageGarde } from "@/types";

import { DRAPEAU } from "./drapeau";
import type { DefinitionGarde, LigneGarde } from "./page-garde";

export const COULEURS: readonly { valeur: string; nom: string }[] = [
  { valeur: "000000", nom: "Noir" },
  { valeur: "1F3864", nom: "Bleu" },
  { valeur: "00693E", nom: "Vert" },
  { valeur: "7B1E2B", nom: "Bordeaux" },
  { valeur: "8A6A12", nom: "Doré" },
];

export const LIBELLES_CADRE: Record<CadrePage, string> = {
  aucun: "Aucun",
  simple: "Simple",
  double: "Double",
};

export const DECOR_VIDE: DecorGarde = {
  logoGauche: null,
  drapeau: false,
  logoDroite: null,
  cadre: "aucun",
  couleurCadre: COULEURS[0].valeur,
  couleurFilets: COULEURS[0].valeur,
};

/** Distance du cadre au bord de la page, en points. */
export const MARGE_CADRE = 24;

// En points : 2,2 cm de haut au plus, pour qu'un logo très haut ne pousse pas le texte.
const HAUTEUR_MAX = 62;
const LARGEUR_MAX = 130;
const HAUTEUR_DRAPEAU = 42;

export interface ImagePlacee {
  id: "logoGauche" | "drapeau" | "logoDroite";
  // Texte lu par les lecteurs d'écran.
  description: string;
  donnees: string;
  // En points.
  largeur: number;
  hauteur: number;
}

/** Une case de la rangée d'images ; vide pour garder les autres à leur place. */
export interface CaseImage {
  alignement: LigneGarde["alignement"];
  image: ImagePlacee | null;
}

const estLisible = (image: ImageGarde | null): image is ImageGarde =>
  image !== null &&
  /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(image.donnees) &&
  image.largeur > 0 &&
  image.hauteur > 0;

function placer(
  id: ImagePlacee["id"],
  description: string,
  image: ImageGarde,
  hauteurMax: number
): ImagePlacee {
  const echelle = Math.min(hauteurMax / image.hauteur, LARGEUR_MAX / image.largeur);
  return {
    id,
    description,
    donnees: image.donnees,
    largeur: image.largeur * echelle,
    hauteur: image.hauteur * echelle,
  };
}

/**
 * Rangée d'images en haut de la page : à gauche, au centre et à droite. Une image seule suit
 * l'alignement du modèle. Vide s'il n'y a aucune image.
 */
export function rangeeImages(decor: DecorGarde, modele: DefinitionGarde): CaseImage[] {
  const { logoGauche, logoDroite } = decor;
  const cases = [
    estLisible(logoGauche)
      ? placer("logoGauche", "Logo de l'établissement", logoGauche, HAUTEUR_MAX)
      : null,
    decor.drapeau ? placer("drapeau", "Drapeau du Sénégal", DRAPEAU, HAUTEUR_DRAPEAU) : null,
    estLisible(logoDroite) ? placer("logoDroite", "Second logo", logoDroite, HAUTEUR_MAX) : null,
  ];
  const presentes = cases.filter((c) => c !== null);
  if (presentes.length === 0) return [];
  if (presentes.length === 1)
    return [{ alignement: modele.lignes[0].alignement, image: presentes[0] }];
  return (["left", "center", "right"] as const).map((alignement, i) => ({
    alignement,
    image: cases[i],
  }));
}
