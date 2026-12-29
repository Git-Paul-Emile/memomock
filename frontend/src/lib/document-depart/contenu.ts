/**
 * Contenu du document de départ, déduit du profil : les pages attendues dans l'ordre, les chapitres
 * du plan et, à la place du texte, ce qui est attendu. Indépendant du format Word (voir word.ts).
 */

import { segmenter } from "@/lib/analyse/segmentation";
import { consigneRegle } from "@/lib/regles/consignes";
import { avecChapitres, estCorpsDuTexte, optionEnregistree } from "@/lib/regles/profil";
import type { LivrableProfil, ModelePage, ProfilPedagogique } from "@/types";

import { consigne } from "./consignes";

export type Bloc =
  | {
      type: "titre";
      texte: string;
      nouvellePage: boolean;
      // Numéro du chapitre, écrit par la numérotation automatique de Word.
      chapitre?: number;
      // Titre à ne pas reprendre dans le sommaire (le sommaire lui-même).
      horsSommaire?: boolean;
    }
  | { type: "consignes"; textes: string[] }
  | { type: "ligne"; libelle: string; consigne: string }
  | { type: "champ"; instruction: string; consigne: string };

const titre = (texte: string, nouvellePage = true): Bloc => ({
  type: "titre",
  texte,
  nouvellePage,
});
/** Ce qu'il faut écrire, puis ce que l'encadreur exige et une aide éventuelle. */
const aEcrire = (texte: string, exigees: string[] = [], aide?: string): Bloc => ({
  type: "consignes",
  textes: [
    consigne(texte),
    ...exigees.map((t) => consigne(t, "À respecter")),
    ...(aide ? [consigne(aide, "Aide")] : []),
  ],
});
const MISE_A_JOUR =
  "Quand votre document est prêt : clic droit ici, puis « Mettre à jour les champs »";
const champ = (instruction: string, objet: string): Bloc => ({
  type: "champ",
  instruction,
  consigne: consigne(`${objet} se remplit automatiquement. ${MISE_A_JOUR}`, "Aide"),
});

const SANS_NUMERO = "pour ajouter des sous-titres ici, utilisez le style « Titre 2 sans numéro »";

/** Ce que l'encadreur demande précisément dans cette page (problématique, norme...). */
function exigences(profil: ProfilPedagogique, livrable: LivrableProfil): string[] {
  const ids = [livrable.id, ...(livrable.chapitre ? ["STR-DEVELOPPEMENT"] : [])];
  return profil.regles.flatMap((r) =>
    r.options.flatMap((s) => {
      const option = optionEnregistree(s, r.regleId);
      const visee =
        option &&
        (ids.includes(option.cible ?? "") ||
          (Array.isArray(option.lieu) && option.lieu.some((l) => ids.includes(l))));
      return visee ? [consigneRegle(option, s.parametres, profil.niveau)] : [];
    })
  );
}

/** Titre choisi par l'encadreur, s'il est reconnu à l'analyse ; sinon, le titre habituel. */
function titreReconnu(livrable: LivrableProfil, habituel: string): string {
  const [section] = segmenter(`## ${livrable.nom}\nTexte.`, [livrable.modele!]);
  return section.trouvee ? livrable.nom : habituel;
}

function blocsDuLivrable(profil: ProfilPedagogique, l: LivrableProfil): Bloc[] {
  const demandes = exigences(profil, l);
  if (l.chapitre || estCorpsDuTexte(l)) {
    return [
      {
        type: "titre",
        texte: l.chapitre ? l.nom : consigne("titre du chapitre"),
        nouvellePage: true,
        chapitre: l.chapitre ?? 1,
      },
      aEcrire(
        "le contenu de ce chapitre",
        demandes,
        "pour vos sous-titres, utilisez les styles « Titre 2 » puis « Titre 3 » ; ils se numérotent seuls"
      ),
    ];
  }
  const simple = (habituel: string, aide?: string) => [
    titre(titreReconnu(l, habituel)),
    aEcrire(l.description || habituel, demandes, aide),
  ];
  const parModele: Partial<Record<ModelePage, () => Bloc[]>> = {
    "STR-DEDICACES": () => [
      titre("Dédicaces"),
      aEcrire("votre dédicace"),
      titre("Remerciements"),
      aEcrire("les personnes que vous remerciez, et pourquoi"),
    ],
    "STR-RESUME": () => [
      titre("Résumé"),
      aEcrire("le résumé de votre travail en français", demandes),
      titre("Abstract", false),
      aEcrire("la traduction anglaise de votre résumé"),
    ],
    "STR-MOTS-CLES": () => [
      {
        type: "ligne",
        libelle: "Mots-clés : ",
        consigne: consigne("3 à 8 mots-clés, séparés par des virgules"),
      },
      { type: "ligne", libelle: "Keywords: ", consigne: consigne("les mêmes en anglais") },
    ],
    "STR-SOMMAIRE": () => [
      { ...titre(titreReconnu(l, "Sommaire")), horsSommaire: true } as Bloc,
      champ('TOC \\t "Titre 1;1" \\h \\z', "le sommaire"),
    ],
    "STR-TDM": () => [
      { ...titre(titreReconnu(l, "Table des matières")), horsSommaire: true } as Bloc,
      champ(
        'TOC \\t "Titre 1;1;Titre 2;2;Titre 2 sans numéro;2;Titre 3;3" \\h \\z',
        "la table des matières"
      ),
    ],
    "STR-LISTES": () => [
      titre("Liste des figures"),
      champ('TOC \\h \\z \\c "Figure"', "la liste des figures"),
      titre("Liste des tableaux", false),
      champ('TOC \\h \\z \\c "Tableau"', "la liste des tableaux"),
      titre("Liste des sigles et abréviations", false),
      aEcrire("chaque sigle utilisé et sa signification, par ordre alphabétique"),
    ],
    "STR-INTRO": () => simple("Introduction générale", SANS_NUMERO),
    "STR-CONCLUSION": () => simple("Conclusion générale", SANS_NUMERO),
    "STR-BIBLIO": () => simple("Bibliographie"),
    "STR-ANNEXES": () => simple("Annexes"),
  };
  // Page créée par l'encadreur : son titre sert à la reconnaître.
  return (
    (l.modele && parModele[l.modele]?.()) ?? [
      titre(l.nom),
      aEcrire(l.description || "le contenu de cette page", demandes),
    ]
  );
}

const PAGE_GARDE = "STR-PAGE-GARDE";

export const aUnePageDeGarde = (profil: Pick<ProfilPedagogique, "livrables">) =>
  profil.livrables.some((l) => l.id === PAGE_GARDE);

export interface PlanDocument {
  pageDeGarde: boolean;
  blocs: Bloc[];
}

/** Tout le document, ou une seule partie (à déposer séparément). */
export function contenuDocument(
  profil: ProfilPedagogique,
  livrableId: string | null = null
): PlanDocument {
  const livrables = [...profil.livrables]
    .sort((a, b) => a.ordre - b.ordre)
    .filter((l) => livrableId === null || l.id === livrableId);
  return {
    pageDeGarde: aUnePageDeGarde({ livrables }),
    blocs: livrables.filter((l) => l.id !== PAGE_GARDE).flatMap((l) => blocsDuLivrable(profil, l)),
  };
}

/** Profil tel que le verrait un étudiant qui n'a pas encore choisi ses chapitres. */
export function profilExemple(profil: ProfilPedagogique): ProfilPedagogique {
  const { plan } = profil;
  if (!plan) return profil;
  return avecChapitres(
    profil,
    plan.type === "impose"
      ? plan.parties
      : Array.from({ length: plan.min }, (_, i) => ({
          id: `exemple-${i + 1}`,
          titre: "(titre choisi par l'étudiant)",
        }))
  );
}
