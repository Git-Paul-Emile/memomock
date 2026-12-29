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

/** Saisie d'un commentaire, nouveau ou existant. `enregistrer` lève une CommentaireError. */
export function DialogueCommentaire({
  passage,
  texteInitial = "",
  enregistrer,
  onFermer,
}: {
  passage: string;
  texteInitial?: string;
  enregistrer: (texte: string) => Promise<unknown>;
  onFermer: () => void;
}) {
  const [texte, setTexte] = React.useState(texteInitial);
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [envoi, setEnvoi] = React.useState(false);

  async function soumettre(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      await enregistrer(texte);
      onFermer();
    } catch (err) {
      setErreur(
        err instanceof CommentaireError
          ? err.message
          : "Le commentaire n'a pas été enregistré. Réessayez."
      );
      setEnvoi(false);
    }
  }

  return (
    <Dialog open onOpenChange={(ouvert) => !ouvert && !envoi && onFermer()}>
      {/* Un clic à côté ne doit pas faire perdre un commentaire en cours d'écriture. */}
      <DialogContent onInteractOutside={(e) => e.preventDefault()}>
        <form onSubmit={soumettre} className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {texteInitial ? "Modifier le commentaire" : "Commenter ce passage"}
            </DialogTitle>
            <DialogDescription>
              L&apos;étudiant verra ce commentaire sur le passage, et le livrable sera « À revoir ».
            </DialogDescription>
          </DialogHeader>
          <blockquote className="max-h-32 overflow-y-auto border-l-2 pl-3 text-sm whitespace-pre-line text-muted-foreground italic">
            {passage.replace(/^## /gm, "")}
          </blockquote>
          <div className="space-y-2">
            <Label htmlFor="texte-commentaire">Commentaire</Label>
            <Textarea
              id="texte-commentaire"
              value={texte}
              onChange={(e) => setTexte(e.target.value)}
              maxLength={COMMENTAIRE_MAX}
              rows={4}
              autoFocus
              required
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
            <Button type="submit" disabled={envoi || !texte.trim()}>
              {envoi && <Loader2 className="size-4 animate-spin" />}
              Enregistrer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
