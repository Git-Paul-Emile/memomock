"use client";

import * as React from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";

import { ChoixCouleur } from "@/components/document/choix-couleur";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { LIBELLES_CADRE } from "@/lib/document-depart/decor";
import { LogoError, lireLogo } from "@/lib/document-depart/logo";
import type { CadrePage, DecorGarde, ImageGarde } from "@/types";

function ChampLogo({
  id,
  libelle,
  image,
  onChange,
}: {
  id: string;
  libelle: string;
  image: ImageGarde | null;
  onChange: (image: ImageGarde | null) => void;
}) {
  const champ = React.useRef<HTMLInputElement>(null);
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [lecture, setLecture] = React.useState(false);

  async function lire(fichier: File | undefined) {
    if (!fichier) return;
    setErreur(null);
    setLecture(true);
    try {
      onChange(await lireLogo(fichier));
    } catch (err) {
      setErreur(err instanceof LogoError ? err.message : "Cette image n'a pas pu être lue.");
    }
    setLecture(false);
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{libelle}</Label>
      <div className="flex items-center gap-2">
        {image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image.donnees}
            alt=""
            className="size-12 shrink-0 rounded-md border bg-white object-contain p-1"
          />
        )}
        <input
          ref={champ}
          id={id}
          type="file"
          accept="image/png,image/jpeg"
          className="sr-only"
          tabIndex={-1}
          aria-describedby={erreur ? `${id}-erreur` : undefined}
          onChange={(e) => {
            void lire(e.target.files?.[0]);
            // Le même fichier peut être choisi de nouveau.
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={lecture}
          onClick={() => champ.current?.click()}
        >
          {lecture ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
          {image ? "Remplacer" : "Choisir une image"}
        </Button>
        {image && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Retirer : ${libelle}`}
            onClick={() => onChange(null)}
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </div>
      {erreur && (
        <p id={`${id}-erreur`} role="alert" className="text-sm text-destructive">
          {erreur}
        </p>
      )}
    </div>
  );
}

/** Logos, drapeau, cadre et couleurs de la page de garde. */
export function ReglagesDecor({
  valeur,
  onChange,
}: {
  valeur: DecorGarde;
  onChange: (changement: Partial<DecorGarde>) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <ChampLogo
            id="logo-gauche"
            libelle="Logo de l'établissement"
            image={valeur.logoGauche}
            onChange={(logoGauche) => onChange({ logoGauche })}
          />
          <ChampLogo
            id="logo-droite"
            libelle="Second logo (facultatif)"
            image={valeur.logoDroite}
            onChange={(logoDroite) => onChange({ logoDroite })}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          PNG ou JPG, 5 Mo au plus. L&apos;image est réduite automatiquement.
        </p>
        <div className="flex items-center gap-2">
          <Checkbox
            id="garde-drapeau"
            checked={valeur.drapeau}
            onCheckedChange={(coche) => onChange({ drapeau: coche === true })}
          />
          <Label htmlFor="garde-drapeau">Ajouter le drapeau du Sénégal</Label>
        </div>
      </div>
      <div className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Cadre autour de la page</legend>
          <div className="flex flex-wrap gap-4 text-sm">
            {(Object.keys(LIBELLES_CADRE) as CadrePage[]).map((c) => (
              <label key={c} className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="cadre"
                  value={c}
                  checked={valeur.cadre === c}
                  onChange={() => onChange({ cadre: c })}
                  className="accent-[var(--primary)]"
                />
                {LIBELLES_CADRE[c]}
              </label>
            ))}
          </div>
        </fieldset>
        {valeur.cadre !== "aucun" && (
          <ChoixCouleur
            id="couleur-cadre"
            libelle="Couleur du cadre"
            valeur={valeur.couleurCadre}
            onChange={(couleurCadre) => onChange({ couleurCadre })}
          />
        )}
        <ChoixCouleur
          id="couleur-filets"
          libelle="Couleur des traits autour du thème"
          valeur={valeur.couleurFilets}
          onChange={(couleurFilets) => onChange({ couleurFilets })}
        />
      </div>
    </div>
  );
}
