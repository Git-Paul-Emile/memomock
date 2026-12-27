"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useInvalidation } from "@/hooks/use-donnees";
import { renommerClasse } from "@/lib/classes";
import { InscriptionError, creerClasse } from "@/lib/import/service";
import type { Classe } from "@/types";

/**
 * Création d'une classe (les étudiants s'ajoutent ensuite depuis sa page), ou changement de nom
 * si `classe` est fournie.
 */
export function DialogueClasse({ encadrantId, classe }: { encadrantId: string; classe?: Classe }) {
  const router = useRouter();
  const invalider = useInvalidation();
  const [ouvert, setOuvert] = React.useState(false);
  const [nom, setNom] = React.useState(classe?.nom ?? "");
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [envoi, setEnvoi] = React.useState(false);

  async function soumettre(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      if (classe) {
        await renommerClasse(classe, nom);
        await invalider();
        toast.success("Classe renommée.");
        setOuvert(false);
        return;
      }
      const creee = await creerClasse(nom, encadrantId);
      await invalider();
      toast.success(`Classe « ${creee.nom} » créée (identifiant ${creee.code}).`);
      setOuvert(false);
      router.push(`/encadrant/classes/${creee.id}`);
    } catch (err) {
      setErreur(
        err instanceof InscriptionError ? err.message : "Enregistrement impossible. Réessayez."
      );
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Dialog
      open={ouvert}
      onOpenChange={(v) => {
        setOuvert(v);
        setNom(classe?.nom ?? "");
        setErreur(null);
      }}
    >
      <DialogTrigger asChild>
        {classe ? (
          <Button variant="outline">
            <Pencil className="size-4" />
            Renommer
          </Button>
        ) : (
          <Button>
            <Plus className="size-4" />
            Nouvelle classe
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={soumettre} noValidate>
          <DialogHeader>
            <DialogTitle>{classe ? "Renommer la classe" : "Nouvelle classe"}</DialogTitle>
            <DialogDescription>
              {classe
                ? `L'identifiant de la classe (${classe.code}) ne change pas : vos étudiants se connectent comme avant.`
                : "Un identifiant de classe est généré automatiquement. Vous ajouterez ensuite les étudiants un par un depuis la page de la classe."}
            </DialogDescription>
          </DialogHeader>
          <div className="my-4 space-y-2">
            <Label htmlFor="nom-classe">Nom de la classe</Label>
            <Input
              id="nom-classe"
              value={nom}
              maxLength={100}
              placeholder="Master 1 Informatique"
              aria-invalid={Boolean(erreur)}
              onChange={(e) => setNom(e.target.value)}
              autoFocus
            />
            {erreur && (
              <p role="alert" className="text-sm text-destructive">
                {erreur}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={envoi}>
              {envoi && <Loader2 className="size-4 animate-spin" />}
              {classe ? "Enregistrer" : "Créer la classe"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
