"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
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
import { useInvalidation } from "@/hooks/use-donnees";
import { modifierEtudiant } from "@/lib/classes";
import { InscriptionError } from "@/lib/import/service";
import type { Classe, Etudiant } from "@/types";

import { ChampsEtudiant, schemaEtudiant, type SaisieEtudiant } from "./champs-etudiant";

/** Modification du nom et de l'e-mail d'un étudiant. Monté à l'ouverture, démonté à la fermeture. */
export function DialogueEtudiant({
  etudiant,
  classe,
  onFermer,
}: {
  etudiant: Etudiant;
  classe: Classe;
  onFermer: () => void;
}) {
  const invalider = useInvalidation();
  const form = useForm<SaisieEtudiant>({
    resolver: zodResolver(schemaEtudiant),
    defaultValues: { prenom: etudiant.prenom, nom: etudiant.nom, email: etudiant.email },
  });
  const [erreur, setErreur] = React.useState<string | null>(null);
  const envoi = form.formState.isSubmitting;

  async function soumettre(valeurs: SaisieEtudiant) {
    setErreur(null);
    try {
      const { emailEnvoye } = await modifierEtudiant(
        etudiant,
        valeurs,
        classe,
        `${window.location.origin}/login`
      );
      await invalider();
      toast.success(
        emailEnvoye
          ? `Étudiant modifié. Identifiants envoyés à ${valeurs.email} (envoi simulé).`
          : "Étudiant modifié."
      );
      onFermer();
    } catch (err) {
      if (err instanceof InscriptionError && err.champ && err.champ !== "classe") {
        form.setError(err.champ, { message: err.message });
      } else {
        setErreur(
          err instanceof InscriptionError ? err.message : "Modification impossible. Réessayez."
        );
      }
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && !envoi && onFermer()}>
      <DialogContent>
        <form onSubmit={form.handleSubmit(soumettre)} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Modifier l&apos;étudiant</DialogTitle>
            <DialogDescription>
              {`Son identifiant (${etudiant.identifiant}) ne change pas. Si vous changez l'e-mail, ses identifiants sont envoyés à la nouvelle adresse (envoi simulé).`}
            </DialogDescription>
          </DialogHeader>
          <ChampsEtudiant form={form} prefixe="modifier" />
          {erreur && (
            <p role="alert" className="text-sm text-destructive">
              {erreur}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={envoi}>
              {envoi && <Loader2 className="size-4 animate-spin" />}
              Enregistrer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
