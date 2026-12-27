"use client";

import * as React from "react";
import { Loader2, RotateCcw } from "lucide-react";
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
import { lieuReglable } from "@/lib/analyse/cibles";
import type { CiblePage } from "@/lib/pages/bibliotheque";
import type { OptionCatalogue } from "@/lib/regles/catalogue";
import {
  DESCRIPTION_MAX,
  LIBELLE_MAX,
  adapterOption,
  reinitialiserStandard,
} from "@/lib/regles/service";

import { ChampTexte } from "./champ-texte";
import { ChoixLieu } from "./choix-lieu";

// Le volume n'a pas de valeur unique d'origine : elle dépend du niveau du profil.
const SELON_NIVEAU = "selon-niveau";

/** Adaptation d'une option standard : textes, valeurs et lieu par défaut (le contrôle reste le même). */
export function DialogueOptionStandard({
  encadrantId,
  option,
  pages,
  onFermer,
  onEnregistre,
}: {
  encadrantId: string;
  option: OptionCatalogue;
  pages: CiblePage[];
  onFermer: () => void;
  onEnregistre: () => Promise<void>;
}) {
  const parametres = option.parametres ?? [];
  const [libelle, setLibelle] = React.useState(option.libelle);
  const [description, setDescription] = React.useState(option.description);
  const [valeurs, setValeurs] = React.useState<Record<string, string>>(() =>
    Object.fromEntries(parametres.map((p) => [p.cle, option.defauts[p.cle] ?? p.defaut]))
  );
  const [lieu, setLieu] = React.useState(option.lieu ?? null);
  const terminer = async (message: string) => {
    await onEnregistre();
    toast.success(message);
    onFermer();
  };
  const { envoi, envoyer, erreurDe } = useEnvoiRegle(async () => {
    await adapterOption(encadrantId, option.id, { libelle, description }, valeurs, lieu);
    await terminer("Option modifiée.");
  });
  return (
    <Dialog open onOpenChange={(v) => !v && onFermer()}>
      <DialogContent>
        <form onSubmit={envoyer} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Modifier l&apos;option</DialogTitle>
            <DialogDescription>
              Vos textes et vos valeurs par défaut serviront dans vos profils. La façon de vérifier
              l&apos;option ne change pas.
            </DialogDescription>
          </DialogHeader>
          <ChampTexte
            id="standard-libelle"
            label="Nom de l'option"
            valeur={libelle}
            onChange={setLibelle}
            max={LIBELLE_MAX}
            erreur={erreurDe("libelle")}
          />
          <ChampTexte
            id="standard-description"
            label="Description"
            valeur={description}
            onChange={setDescription}
            max={DESCRIPTION_MAX}
            lignes={3}
            erreur={erreurDe("description")}
          />
          {parametres.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">
                Valeurs par défaut des nouveaux profils
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {parametres.map((p) => (
                  <div key={p.cle} className="space-y-1">
                    <Label htmlFor={`defaut-${p.cle}`} className="text-xs text-muted-foreground">
                      {p.libelle}
                    </Label>
                    <Select
                      value={valeurs[p.cle] || SELON_NIVEAU}
                      onValueChange={(v) =>
                        setValeurs({ ...valeurs, [p.cle]: v === SELON_NIVEAU ? "" : v })
                      }
                    >
                      <SelectTrigger id={`defaut-${p.cle}`} size="sm" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {p.defaut === "" && (
                          <SelectItem value={SELON_NIVEAU}>Selon le niveau</SelectItem>
                        )}
                        {p.choix.map((c) => (
                          <SelectItem key={c.valeur} value={c.valeur}>
                            {c.libelle}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </fieldset>
          )}
          {lieuReglable(option) && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Pages concernées</legend>
              <ChoixLieu
                id="standard-lieu"
                option={option}
                lieu={lieu}
                pages={pages}
                onChange={setLieu}
              />
              <p className="text-xs text-muted-foreground">
                Proposé dans vos nouveaux profils ; vous pourrez l&apos;ajuster dans chacun.
              </p>
            </fieldset>
          )}
          {erreurDe(null) && (
            <p role="alert" className="text-sm text-destructive">
              {erreurDe(null)}
            </p>
          )}
          <DialogFooter>
            {option.modifiee && (
              <Button
                type="button"
                variant="outline"
                disabled={envoi}
                onClick={async () => {
                  await reinitialiserStandard(encadrantId, option.id);
                  await terminer("Option d'origine rétablie.");
                }}
              >
                <RotateCcw className="size-4" />
                Rétablir l&apos;origine
              </Button>
            )}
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
