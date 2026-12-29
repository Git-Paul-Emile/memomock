/**
 * Modèles de page de garde. Une seule description sert à l'aperçu à l'écran et au fichier Word :
 * ce que l'étudiant choisit est ce qu'il reçoit. Fonctions pures.
 *
 * Aucune ligne n'est en gras : une ligne en gras et de grande taille serait prise, à l'analyse,
 * pour un titre du document sans style de titre.
 */

import { LIBELLES_NIVEAU, type ModelePageGarde, type Niveau, type PageGarde } from "@/types";

export type ChampGarde =
  | "republique"
  | "devise"
  | "ministere"
  | "etablissement"
  | "departement"
  | "nature"
  | "filiere"
  | "theme"
  | "auteur"
  | "formateur"
  | "annee";

export interface LigneGarde {
  champ: ChampGarde;
  alignement: "left" | "center" | "right";
  // En points, pour une page A4.
  taille: number;
  avant: number;
  filets?: "cadre" | "haut" | "bas" | "haut-bas";
}

export interface DefinitionGarde {
  id: ModelePageGarde;
  nom: string;
  description: string;
  lignes: LigneGarde[];
}

const ligne = (
  champ: ChampGarde,
  alignement: LigneGarde["alignement"],
  taille: number,
  avant: number,
  filets?: LigneGarde["filets"]
): LigneGarde => ({ champ, alignement, taille, avant, ...(filets ? { filets } : {}) });

export const MODELES_GARDE: readonly DefinitionGarde[] = [
  {
    id: "classique",
    nom: "Classique",
    description: "Centrée, thème encadré",
    lignes: [
      ligne("etablissement", "center", 16, 0),
      ligne("departement", "center", 13, 6),
      ligne("nature", "center", 18, 90),
      ligne("filiere", "center", 13, 6),
      ligne("theme", "center", 22, 60, "cadre"),
      ligne("auteur", "center", 14, 70),
      ligne("formateur", "center", 14, 12),
      ligne("annee", "center", 13, 120),
    ],
  },
  {
    id: "sobre",
    nom: "Sobre",
    description: "Alignée à gauche, filet sous le thème",
    lignes: [
      ligne("etablissement", "left", 14, 0),
      ligne("departement", "left", 12, 4),
      ligne("nature", "left", 13, 140),
      ligne("theme", "left", 26, 10, "bas"),
      ligne("filiere", "left", 13, 14),
      ligne("auteur", "left", 14, 110),
      ligne("formateur", "left", 13, 8),
      ligne("annee", "left", 13, 120),
    ],
  },
  {
    id: "filets",
    nom: "Filets",
    description: "Thème entre deux filets, auteur et formateur face à face",
    lignes: [
      ligne("etablissement", "center", 16, 0, "bas"),
      ligne("departement", "center", 13, 8),
      ligne("annee", "center", 13, 60),
      ligne("nature", "center", 16, 40),
      ligne("filiere", "center", 13, 6),
      ligne("theme", "center", 22, 40, "haut-bas"),
      ligne("auteur", "left", 14, 90),
      ligne("formateur", "right", 14, 16),
    ],
  },
];

/** Nom en vigueur depuis le décret n° 2026-1130 du 1er juin 2026 ; l'étudiant peut le modifier. */
export const MINISTERE =
  "Ministère de l'Enseignement supérieur, de la Recherche et de l'Innovation";

const HAUTEUR_EN_TETE = 60;
/** Hauteur de la rangée des logos et du drapeau, avec l'espace qui la suit. */
const HAUTEUR_IMAGES = 72;
const ESPACE_MIN = 20;

/** Reprend la hauteur demandée sur les plus grands espaces, pour que tout tienne sur une page. */
function resserrer(lignes: LigneGarde[], hauteur: number): LigneGarde[] {
  const espaces = lignes.map((l) => l.avant);
  for (let reste = hauteur; reste > 0; reste -= 10) {
    const max = Math.max(...espaces);
    if (max <= ESPACE_MIN) break;
    espaces[espaces.indexOf(max)] -= 10;
  }
  return lignes.map((l, i) => ({ ...l, avant: espaces[i] }));
}

/** Lignes d'un modèle, avec l'en-tête officiel et la place des images s'ils sont demandés. */
export function lignesGarde(
  modele: DefinitionGarde,
  garde: Pick<PageGarde, "enTete">,
  avecImages = false
): LigneGarde[] {
  const { enTete } = garde;
  if (!enTete && !avecImages) return modele.lignes;
  const lignes = resserrer(
    modele.lignes,
    (enTete ? HAUTEUR_EN_TETE : 0) + (avecImages ? HAUTEUR_IMAGES : 0)
  );
  const [{ alignement }] = lignes;
  const toutes = enTete
    ? [
        ligne("republique", alignement, 13, 0),
        ligne("devise", alignement, 11, 2),
        ligne("ministere", alignement, 12, 8),
        { ...lignes[0], avant: 18 },
        ...lignes.slice(1),
      ]
    : lignes;
  return avecImages ? [{ ...toutes[0], avant: 10 }, ...toutes.slice(1)] : toutes;
}

export const GARDE_VIDE: PageGarde = {
  modele: "classique",
  etablissement: "",
  departement: "",
  formateur: "",
  annee: "",
};

export const CHAMP_MAX = 120;

/** « 2026-2027 » : l'année académique change en septembre. */
export function anneeAcademique(date = new Date()): string {
  const debut = date.getMonth() >= 8 ? date.getFullYear() : date.getFullYear() - 1;
  return `${debut}-${debut + 1}`;
}

export type ErreursGarde = Partial<Record<"etablissement" | "formateur" | "annee", string>>;

export function erreursGarde(garde: PageGarde): ErreursGarde {
  const erreurs: ErreursGarde = {};
  if (!garde.etablissement.trim()) erreurs.etablissement = "Indiquez votre établissement.";
  if (!garde.formateur.trim()) erreurs.formateur = "Indiquez le nom de votre formateur.";
  // L'analyse exige une année sur la page de garde.
  if (!/(19|20)\d{2}/.test(garde.annee))
    erreurs.annee = "Indiquez l'année académique, par exemple 2026-2027.";
  return erreurs;
}

export interface IdentiteMemoire {
  auteur: string;
  theme: string;
  niveau: Niveau;
  filiere: string;
}

/** Texte de chaque champ ; une chaîne vide n'est pas affichée. */
export function textesGarde(
  garde: PageGarde,
  { auteur, theme, niveau, filiere }: IdentiteMemoire
): Record<ChampGarde, string> {
  const propre = (s: string) => s.replace(/\s+/g, " ").trim();
  const nature =
    niveau === "doctorat" ? "Thèse de doctorat" : `Mémoire de ${LIBELLES_NIVEAU[niveau]}`;
  const { enTete } = garde;
  return {
    republique: enTete ? "République du Sénégal" : "",
    devise: enTete ? "Un Peuple – Un But – Une Foi" : "",
    ministere: enTete ? propre(garde.ministere ?? "") : "",
    etablissement: propre(garde.etablissement),
    departement: propre(garde.departement),
    nature,
    filiere: propre(filiere),
    theme: propre(theme),
    auteur: `Présenté par : ${propre(auteur)}`,
    formateur: `Sous la direction de : ${propre(garde.formateur)}`,
    annee: `Année académique ${propre(garde.annee)}`,
  };
}

/** Un thème long est écrit plus petit, pour tenir sur la page avec le reste. */
export const tailleLigne = (l: LigneGarde, texte: string) =>
  l.champ === "theme" && texte.length > 110 ? l.taille * 0.75 : l.taille;
