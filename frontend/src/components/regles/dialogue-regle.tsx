"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useEnvoiRegle } from "@/hooks/use-envoi-regle";
import { DESCRIPTION_MAX, LIBELLE_MAX, enregistrerRegle } from "@/lib/regles/service";
import type { RegleEncadrant } from "@/types";

import { ChampTexte } from "./champ-texte";

/** Création ou modification d'une règle de l'encadreur (à côté des quatre règles standard). */
export function DialogueRegle({
  encadrantId,
  regle,
  onFermer,
  onEnregistre,
}: {
  encadrantId: string;
  regle: RegleEncadrant | null;
  onFermer: () => void;
  onEnregistre: () => Promise<void>;
}) {
  const [libelle, setLibelle] = React.useState(regle?.libelle ?? "");
  const [description, setDescription] = React.useState(regle?.description ?? "");
  const { envoi, envoyer, erreurDe } = useEnvoiRegle(async () => {
    await enregistrerRegle(encadrantId, regle, { libelle, description });
    await onEnregistre();
    toast.success(regle ? "Règle modifiée." : "Règle créée. Ajoutez-lui des options.");
    onFermer();
  });
  return (
    <Dialog open onOpenChange={(v) => !v && onFermer()}>
      <DialogContent>
        <form onSubmit={envoyer} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{regle ? "Modifier la règle" : "Nouvelle règle"}</DialogTitle>
            <DialogDescription>
              Une règle regroupe des options. Créez-en une si vos exigences n&apos;entrent dans
              aucune des quatre règles standard.
            </DialogDescription>
          </DialogHeader>
          <ChampTexte
            id="regle-libelle"
            label="Nom de la règle"
            valeur={libelle}
            onChange={setLibelle}
            max={LIBELLE_MAX}
            placeholder="Éthique de la recherche"
            erreur={erreurDe("libelle")}
          />
          <ChampTexte
            id="regle-description"
            label="Description"
            valeur={description}
            onChange={setDescription}
            max={DESCRIPTION_MAX}
            lignes={3}
            placeholder="Ce que couvre cette règle."
            erreur={erreurDe("description")}
          />
          {erreurDe(null) && (
            <p role="alert" className="text-sm text-destructive">
              {erreurDe(null)}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={envoi}>
              {envoi && <Loader2 className="size-4 animate-spin" />}
              {regle ? "Enregistrer" : "Créer la règle"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
