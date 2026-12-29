"use client";

import * as React from "react";
import { toast } from "sonner";

import {
  DialogueCommentaire,
  type SaisieCommentaire,
} from "@/components/suivi/dialogue-commentaire";
import { useConfirmation } from "@/context/confirmation-context";
import { useInvalidation } from "@/hooks/use-donnees";
import {
  CommentaireError,
  cloreCommentaire,
  estCorrige,
  modifierCommentaire,
  repondreCommentaire,
  rouvrirCommentaire,
  supprimerCommentaire,
} from "@/lib/commentaires";
import type { Commentaire } from "@/types";

export type ActionsCommentaire = Omit<ReturnType<typeof useActionsCommentaire>, "dialogue">;

/**
 * Actions sur un commentaire, communes à la lecture du texte et à la liste des commentaires.
 * `dialogue` est à placer dans l'écran appelant.
 */
export function useActionsCommentaire() {
  const invalider = useInvalidation();
  const confirmer = useConfirmation();
  const [saisie, setSaisie] = React.useState<SaisieCommentaire | null>(null);

  /** Ouvre la saisie ; les données sont rechargées même si l'enregistrement est refusé. */
  const demander = (s: SaisieCommentaire, succes: string) =>
    setSaisie({
      ...s,
      enregistrer: async (texte) => {
        try {
          await s.enregistrer(texte);
          toast.success(succes);
        } finally {
          await invalider();
        }
      },
    });

  async function executer(action: () => Promise<unknown>, succes: string) {
    try {
      await action();
      toast.success(succes);
    } catch (err) {
      toast.error(
        err instanceof CommentaireError ? err.message : "L'enregistrement a échoué. Réessayez."
      );
    }
    await invalider();
  }

  return {
    demander,
    modifier: (c: Commentaire) =>
      demander(
        {
          titre: "Modifier le commentaire",
          description: "Possible tant que l'étudiant n'a pas répondu.",
          passage: c.passage,
          libelle: "Commentaire",
          action: "Enregistrer",
          texteInitial: c.texte,
          enregistrer: (texte) => modifierCommentaire(c.id, texte),
        },
        "Commentaire modifié."
      ),
    supprimer: async (c: Commentaire) => {
      const ok = await confirmer({
        titre: "Supprimer ce commentaire ?",
        description: "L'étudiant ne le verra plus. Le livrable retrouve l'état donné par l'IA.",
        action: "Supprimer",
        destructive: true,
      });
      if (ok) await executer(() => supprimerCommentaire(c.id), "Commentaire supprimé.");
    },
    clore: (c: Commentaire) => executer(() => cloreCommentaire(c.id), "Commentaire clos."),
    rouvrir: (c: Commentaire) =>
      demander(
        {
          titre: "Rouvrir le commentaire",
          description: "Le livrable repassera « À revoir » jusqu'à la réponse de l'étudiant.",
          passage: c.position?.passage ?? c.passage,
          libelle: "Ce qu'il reste à corriger",
          action: "Rouvrir",
          enregistrer: (texte) => rouvrirCommentaire(c.id, texte),
        },
        "Commentaire rouvert : le livrable est « À revoir »."
      ),
    repondre: (c: Commentaire) => {
      const corrige = estCorrige(c, c.position);
      demander(
        {
          titre: "Répondre au commentaire",
          description: corrige
            ? "Vous avez modifié ce passage. Ajoutez une note si besoin."
            : "Ce passage n'a pas changé. Pour le corriger, déposez une nouvelle version. Pour le garder, expliquez pourquoi.",
          passage: c.position?.passage ?? c.passage,
          libelle: corrige ? "Note (facultative)" : "Votre réponse",
          action: "Répondre",
          facultatif: corrige,
          enregistrer: (texte) => repondreCommentaire(c.id, texte),
        },
        "Réponse envoyée à votre encadreur."
      );
    },
    dialogue: saisie && <DialogueCommentaire saisie={saisie} onFermer={() => setSaisie(null)} />,
  };
}
