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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { PageError, creerPage, modifierPage, type DonneesPage } from "@/lib/pages/service";
import { CATEGORIE_PAGE_PAR_DEFAUT, type PageStandard } from "@/types";

interface Props {
  encadrantId: string;
  /** Page modifiée ; null pour une création. */
  page: PageStandard | null;
  ouvert: boolean;
  categories: string[];
  onFermer: () => void;
  onEnregistre: () => Promise<void>;
}

const vide = (): DonneesPage => ({
  categorie: CATEGORIE_PAGE_PAR_DEFAUT,
  titre: "",
  description: "",
  obligatoireParDefaut: true,
});

/** Création ou modification d'une page standard (catégorie, titre, description). */
export function DialoguePage({
  encadrantId,
  page,
  ouvert,
  categories,
  onFermer,
  onEnregistre,
}: Props) {
  // Le composant est monté à chaque ouverture (clé côté parent) : l'état part de la page.
  const [donnees, setDonnees] = React.useState<DonneesPage>(() =>
    page
      ? {
          categorie: page.categorie,
          titre: page.titre,
          description: page.description,
          obligatoireParDefaut: page.obligatoireParDefaut,
        }
      : vide()
  );
  const [erreur, setErreur] = React.useState<PageError | null>(null);
  const [envoi, setEnvoi] = React.useState(false);

  async function soumettre(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      if (page) await modifierPage(page, donnees);
      else await creerPage(encadrantId, donnees);
      await onEnregistre();
      toast.success(page ? "Page modifiée." : "Page créée.");
      onFermer();
    } catch (err) {
      setErreur(
        err instanceof PageError ? err : new PageError("Enregistrement impossible. Réessayez.")
      );
    } finally {
      setEnvoi(false);
    }
  }

  const erreurChamp = (champ: PageError["champ"]) =>
    erreur && erreur.champ === champ ? (
      <p role="alert" className="text-sm text-destructive">
        {erreur.message}
      </p>
    ) : null;

  return (
    <Dialog open={ouvert} onOpenChange={(v) => !v && onFermer()}>
      <DialogContent>
        <form onSubmit={soumettre} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{page ? "Modifier la page" : "Nouvelle page standard"}</DialogTitle>
            <DialogDescription>
              Une page standard est une partie attendue du mémoire. Sélectionnée dans un profil,
              elle devient un livrable suivi dans le Kanban.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="page-titre">Titre</Label>
            <Input
              id="page-titre"
              value={donnees.titre}
              maxLength={120}
              placeholder="Avant-propos"
              aria-invalid={erreur?.champ === "titre"}
              onChange={(e) => setDonnees({ ...donnees, titre: e.target.value })}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              L&apos;étudiant doit reprendre ce titre dans son document pour que la page soit
              repérée.
            </p>
            {erreurChamp("titre")}
          </div>
          <div className="space-y-2">
            <Label htmlFor="page-categorie">Catégorie</Label>
            <Input
              id="page-categorie"
              list="categories-pages"
              value={donnees.categorie}
              maxLength={60}
              aria-invalid={erreur?.champ === "categorie"}
              onChange={(e) => setDonnees({ ...donnees, categorie: e.target.value })}
            />
            <datalist id="categories-pages">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            {erreurChamp("categorie")}
          </div>
          <div className="space-y-2">
            <Label htmlFor="page-description">Description</Label>
            <Textarea
              id="page-description"
              value={donnees.description}
              maxLength={600}
              rows={4}
              placeholder="Ce que la page doit contenir."
              aria-invalid={erreur?.champ === "description"}
              onChange={(e) => setDonnees({ ...donnees, description: e.target.value })}
            />
            {erreurChamp("description")}
          </div>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="page-obligatoire">Obligatoire par défaut dans un nouveau profil</Label>
            <Switch
              id="page-obligatoire"
              checked={donnees.obligatoireParDefaut}
              onCheckedChange={(v) => setDonnees({ ...donnees, obligatoireParDefaut: v })}
            />
          </div>
          {erreur && erreur.champ === null && (
            <p role="alert" className="text-sm text-destructive">
              {erreur.message}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={envoi}>
              {envoi && <Loader2 className="size-4 animate-spin" />}
              {page ? "Enregistrer" : "Créer la page"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
