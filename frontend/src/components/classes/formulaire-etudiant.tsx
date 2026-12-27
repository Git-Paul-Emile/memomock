"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { KeyRound, Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useInvalidation } from "@/hooks/use-donnees";
import { InscriptionError, ajouterEtudiant, type IdentifiantsGeneres } from "@/lib/import/service";
import type { Classe } from "@/types";

import { ChampsEtudiant, schemaEtudiant, type SaisieEtudiant } from "./champs-etudiant";

/** Ajout manuel d'un étudiant (alternative à l'import Excel), identifiants générés. */
export function FormulaireEtudiant({
  classe,
  encadrantId,
}: {
  classe: Classe;
  encadrantId: string;
}) {
  const invalider = useInvalidation();
  const [cree, setCree] = React.useState<IdentifiantsGeneres | null>(null);
  const [erreur, setErreur] = React.useState<string | null>(null);
  const form = useForm<SaisieEtudiant>({
    resolver: zodResolver(schemaEtudiant),
    defaultValues: { prenom: "", nom: "", email: "" },
  });

  async function soumettre(valeurs: SaisieEtudiant) {
    setErreur(null);
    try {
      const resultat = await ajouterEtudiant(
        classe,
        valeurs,
        encadrantId,
        `${window.location.origin}/login`
      );
      setCree(resultat);
      form.reset();
      toast.success(`${resultat.prenom} ${resultat.nom} ajouté(e) à la classe.`);
      await invalider();
    } catch (err) {
      if (err instanceof InscriptionError && err.champ && err.champ !== "classe") {
        form.setError(err.champ, { message: err.message });
      } else {
        setErreur(err instanceof InscriptionError ? err.message : "Ajout impossible. Réessayez.");
      }
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Ajouter un étudiant</CardTitle>
        <CardDescription>
          Son identifiant personnel est généré et lui est envoyé par e-mail (envoi simulé).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(soumettre)}
          className="grid gap-4 md:grid-cols-4 md:items-start"
          noValidate
        >
          <ChampsEtudiant form={form} prefixe="etudiant" />
          <Button type="submit" className="md:mt-6" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <UserPlus className="size-4" />
            )}
            Ajouter
          </Button>
        </form>
        {erreur && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {erreur}
          </p>
        )}
        {cree && (
          <div className="mt-4 flex gap-2 rounded-md border bg-muted/40 p-3 text-sm" role="status">
            <KeyRound className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <p>
              <strong>
                {cree.prenom} {cree.nom}
              </strong>{" "}
              : identifiant de classe{" "}
              <code className="rounded bg-background px-1 font-mono">{cree.codeClasse}</code>,
              identifiant personnel{" "}
              <code className="rounded bg-background px-1 font-mono">{cree.identifiant}</code>.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
