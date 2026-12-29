/**
 * Lecture d'un logo choisi par l'encadreur, dans le navigateur. L'image est redessinée en petit :
 * le fichier Word reste léger, et les informations cachées d'une photo (lieu, appareil) sont
 * perdues.
 */

import type { ImageGarde } from "@/types";

const POIDS_MAX = 5 * 1024 * 1024;
/** Plus grand côté, en pixels : net à l'impression pour un logo de 2 cm. */
const COTES = [480, 320, 200];
const LONGUEUR_MAX = 300_000;

export class LogoError extends Error {}

export async function lireLogo(fichier: File): Promise<ImageGarde> {
  if (fichier.type !== "image/png" && fichier.type !== "image/jpeg")
    throw new LogoError("Choisissez une image PNG ou JPG.");
  if (fichier.size > POIDS_MAX) throw new LogoError("Cette image dépasse 5 Mo.");
  const url = URL.createObjectURL(fichier);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw new LogoError("Cette image n'a pas pu être lue.");
    });
    for (const cote of COTES) {
      const resultat = redessiner(image, cote, fichier.type);
      if (resultat.donnees.length <= LONGUEUR_MAX) return resultat;
    }
    throw new LogoError("Cette image est trop lourde. Essayez le même logo en JPG.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function redessiner(image: HTMLImageElement, cote: number, type: string): ImageGarde {
  const echelle = Math.min(1, cote / Math.max(image.naturalWidth, image.naturalHeight));
  const toile = document.createElement("canvas");
  toile.width = Math.max(1, Math.round(image.naturalWidth * echelle));
  toile.height = Math.max(1, Math.round(image.naturalHeight * echelle));
  const contexte = toile.getContext("2d");
  if (!contexte) throw new LogoError("Cette image n'a pas pu être lue.");
  contexte.imageSmoothingQuality = "high";
  contexte.drawImage(image, 0, 0, toile.width, toile.height);
  return {
    donnees: toile.toDataURL(type, 0.9),
    largeur: toile.width,
    hauteur: toile.height,
  };
}
