"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { COMMENTAIRE_MAX, CommentaireError } from "@/lib/commentaires";

export interface SaisieCommentaire {
  titre: string;
  description: string;
  passage: string;
  libelle: string;
  action: string;
  texteInitial?: string;
  // Vrai si l'on peut valider sans rien écrire.
  facultatif?: boolean;
  // Lève une CommentaireError si la saisie est refusée.
  enregistrer: (texte: string) => Promise<unknown>;
}

/** Saisie d'un commentaire, d'une réponse ou d'un motif de réouverture, avec le passage concerné. */
export function DialogueCommentaire({
  saisie,
  onFermer,
}: {
  saisie: SaisieCommentaire;
  onFermer: () => void;
}) {
  const [texte, setTexte] = React.useState(saisie.texteInitial ?? "");
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [envoi, setEnvoi] = React.useState(false);

  async function soumettre(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      await saisie.enregistrer(texte);
      onFermer();
    } catch (err) {
      setErreur(
        err instanceof CommentaireError ? err.message : "L'enregistrement a échoué. Réessayez."
      );
      setEnvoi(false);
    }
  }

  return (
    <Dialog open onOpenChange={(ouvert) => !ouvert && !envoi && onFermer()}>
      {/* Un clic à côté ne doit pas faire perdre un texte en cours d'écriture. */}
      <DialogContent onInteractOutside={(e) => e.preventDefault()}>
        <form onSubmit={soumettre} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{saisie.titre}</DialogTitle>
            <DialogDescription>{saisie.description}</DialogDescription>
          </DialogHeader>
          <blockquote className="max-h-32 overflow-y-auto border-l-2 pl-3 text-sm whitespace-pre-line text-muted-foreground italic">
            {saisie.passage.replace(/^## /gm, "")}
          </blockquote>
          <div className="space-y-2">
            <Label htmlFor="texte-commentaire">{saisie.libelle}</Label>
            <Textarea
              id="texte-commentaire"
              value={texte}
              onChange={(e) => setTexte(e.target.value)}
              maxLength={COMMENTAIRE_MAX}
              rows={4}
              autoFocus
              required={!saisie.facultatif}
            />
          </div>
          {erreur && (
            <p role="alert" className="text-sm text-destructive">
              {erreur}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onFermer} disabled={envoi}>
              Annuler
            </Button>
            <Button type="submit" disabled={envoi || (!saisie.facultatif && !texte.trim())}>
              {envoi && <Loader2 className="size-4 animate-spin" />}
              {saisie.action}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
