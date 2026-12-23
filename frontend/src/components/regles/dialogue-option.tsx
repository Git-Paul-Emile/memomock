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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEnvoiRegle } from "@/hooks/use-envoi-regle";
import type { RegleCatalogue } from "@/lib/regles/catalogue";
import { idLivrable } from "@/lib/regles/profil";
import {
  CONSIGNE_MAX,
  DESCRIPTION_MAX,
  LIBELLE_MAX,
  RegleError,
  enregistrerOption,
} from "@/lib/regles/service";
import type { OptionEncadrant, PageStandard } from "@/types";

import { ChampTexte } from "./champ-texte";

type Lieu = "pages" | "page" | "document";

const AIDE_LIEU: Record<Lieu, string> = {
  pages: "Résumé, introduction, développement, conclusion et pages que vous avez créées.",
  page: "L'IA n'examine que cette page.",
  document:
    "Pour la cohérence d'ensemble : l'IA reçoit les titres, l'introduction et la conclusion d'un document complet, pas tout le texte.",
};

/** Création ou modification d'une option écrite par l'encadreur, vérifiée par l'IA. */
export function DialogueOption({
  encadrantId,
  regle,
  option,
  pages,
  onFermer,
  onEnregistre,
}: {
  encadrantId: string;
  regle: RegleCatalogue;
  option: OptionEncadrant | null;
  pages: PageStandard[];
  onFermer: () => void;
  onEnregistre: () => Promise<void>;
}) {
  const [libelle, setLibelle] = React.useState(option?.libelle ?? "");
  const [description, setDescription] = React.useState(option?.description ?? "");
  const [consigne, setConsigne] = React.useState(option?.consigne ?? "");
  const [lieu, setLieu] = React.useState<Lieu>(
    option?.portee === "document" ? "document" : option?.cible ? "page" : "pages"
  );
  const [cible, setCible] = React.useState(option?.cible ?? "");
  const { envoi, envoyer, erreurDe } = useEnvoiRegle(async () => {
    if (lieu === "page" && !cible) throw new RegleError("Choisissez la page.", "cible");
    await enregistrerOption(encadrantId, regle.id, option, {
      libelle,
      description,
      consigne,
      portee: lieu === "document" ? "document" : "partie",
      cible: lieu === "page" ? cible : null,
    });
    await onEnregistre();
    toast.success(option ? "Option modifiée." : "Option ajoutée.");
    onFermer();
  });
  return (
    <Dialog open onOpenChange={(v) => !v && onFermer()}>
      <DialogContent>
        <form onSubmit={envoyer} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{option ? "Modifier l'option" : "Nouvelle option"}</DialogTitle>
            <DialogDescription>
              Dans la règle « {regle.libelle} ». L&apos;IA vérifiera que le document respecte votre
              consigne.
            </DialogDescription>
          </DialogHeader>
          <ChampTexte
            id="option-libelle"
            label="Nom de l'option"
            valeur={libelle}
            onChange={setLibelle}
            max={LIBELLE_MAX}
            placeholder="Longueur des phrases"
            erreur={erreurDe("libelle")}
          />
          <ChampTexte
            id="option-consigne"
            label="Consigne donnée à l'étudiant"
            valeur={consigne}
            onChange={setConsigne}
            max={CONSIGNE_MAX}
            lignes={4}
            placeholder="Limitez vos phrases à 30 mots et découpez celles qui sont plus longues."
            aide="Soyez précis : c'est aussi le critère sur lequel l'IA juge."
            erreur={erreurDe("consigne")}
          />
          <ChampTexte
            id="option-description"
            label="Description (facultative)"
            valeur={description}
            onChange={setDescription}
            max={DESCRIPTION_MAX}
            lignes={2}
            erreur={erreurDe("description")}
          />
          <div className="space-y-2">
            <Label htmlFor="option-lieu">Où vérifier ?</Label>
            <Select value={lieu} onValueChange={(v) => setLieu(v as Lieu)}>
              <SelectTrigger id="option-lieu" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pages">Chaque page rédigée</SelectItem>
                <SelectItem value="page">Une page précise</SelectItem>
                <SelectItem value="document">L&apos;ensemble du document</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{AIDE_LIEU[lieu]}</p>
          </div>
          {lieu === "page" && (
            <div className="space-y-2">
              <Label htmlFor="option-cible">Page à vérifier</Label>
              <Select value={cible} onValueChange={setCible}>
                <SelectTrigger id="option-cible" className="w-full">
                  <SelectValue placeholder="Choisir une page" />
                </SelectTrigger>
                <SelectContent>
                  {pages.map((p) => (
                    <SelectItem key={p.id} value={idLivrable(p)}>
                      {p.titre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {erreurDe("cible") && (
                <p role="alert" className="text-sm text-destructive">
                  {erreurDe("cible")}
                </p>
              )}
            </div>
          )}
          {erreurDe(null) && (
            <p role="alert" className="text-sm text-destructive">
              {erreurDe(null)}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={envoi}>
              {envoi && <Loader2 className="size-4 animate-spin" />}
              {option ? "Enregistrer" : "Ajouter l'option"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
