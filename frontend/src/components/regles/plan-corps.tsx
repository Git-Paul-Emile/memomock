"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  PARTIES_MAX,
  TITRE_PARTIE_MAX,
  nettoyerTitrePartie,
  pluriel,
  type SaisiePlan,
} from "@/lib/regles/plan";
import { cn } from "@/lib/utils";
import type { PartiePlan } from "@/types";

const TYPES = [
  {
    type: "libre",
    titre: "Plan libre",
    description: "Chaque étudiant choisit ses chapitres selon son thème, dans vos limites.",
  },
  {
    type: "impose",
    titre: "Plan imposé",
    description: "Tous les étudiants suivent les mêmes chapitres, dans le même ordre.",
  },
] as const;

export const nouvellePartie = (): PartiePlan => ({
  id: `partie-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  titre: "",
});

/** Section « Plan du corps » d'un profil. `saisie` null : ancien profil verrouillé, sans plan. */
export function PlanDuCorps({
  saisie,
  disabled,
  onChange,
}: {
  saisie: SaisiePlan | null;
  disabled: boolean;
  onChange: (saisie: SaisiePlan) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Plan du corps</CardTitle>
        <CardDescription>
          {saisie
            ? "Les chapitres (ou parties) situés entre l'introduction et la conclusion."
            : "Aucun plan n'a été défini dans ce profil, verrouillé avant l'ajout de cette section."}
        </CardDescription>
      </CardHeader>
      {saisie && (
        <CardContent className="space-y-4">
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="sr-only">Type de plan</legend>
            {TYPES.map(({ type, titre, description }) => (
              <label
                key={type}
                className={cn(
                  "flex gap-3 rounded-md border p-3 text-sm",
                  saisie.type === type && "border-primary bg-primary/5",
                  disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer"
                )}
              >
                <input
                  type="radio"
                  name="type-plan"
                  value={type}
                  checked={saisie.type === type}
                  disabled={disabled}
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                  onChange={() =>
                    onChange({
                      ...saisie,
                      type,
                      parties:
                        type === "impose" && saisie.parties.length === 0
                          ? [nouvellePartie()]
                          : saisie.parties,
                    })
                  }
                />
                <span>
                  <span className="block font-medium">{titre}</span>
                  <span className="text-muted-foreground">{description}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {saisie.type === "libre" ? (
            <Limites saisie={saisie} disabled={disabled} onChange={onChange} />
          ) : (
            <ListeParties
              parties={saisie.parties}
              disabled={disabled}
              onChange={(parties) => onChange({ ...saisie, parties })}
            />
          )}
        </CardContent>
      )}
    </Card>
  );
}

interface PropsSaisie {
  saisie: SaisiePlan;
  disabled: boolean;
  onChange: (saisie: SaisiePlan) => void;
}

function Limites({ saisie, disabled, onChange }: PropsSaisie) {
  const champs = [
    { cle: "min", libelle: "Minimum de chapitres" },
    { cle: "max", libelle: "Maximum de chapitres" },
  ] as const;
  return (
    <div className="flex flex-wrap gap-4">
      {champs.map(({ cle, libelle }) => (
        <div key={cle} className="space-y-2">
          <Label htmlFor={`plan-${cle}`}>{libelle}</Label>
          <Input
            id={`plan-${cle}`}
            type="number"
            inputMode="numeric"
            min={1}
            max={PARTIES_MAX}
            step={1}
            className="w-40"
            value={saisie[cle]}
            disabled={disabled}
            onChange={(e) => onChange({ ...saisie, [cle]: e.target.value })}
          />
        </div>
      ))}
    </div>
  );
}

/** Liste ordonnée de parties : ajouter, renommer, déplacer, retirer. */
export function ListeParties({
  parties,
  disabled = false,
  max = PARTIES_MAX,
  autoriserRetrait,
  onChange,
}: {
  parties: PartiePlan[];
  disabled?: boolean;
  max?: number;
  // Demande un accord avant de retirer une partie (ex. chapitre déjà déposé).
  autoriserRetrait?: (partie: PartiePlan) => Promise<boolean>;
  onChange: (parties: PartiePlan[]) => void;
}) {
  // Partie ajoutée par l'utilisateur : le curseur s'y place.
  const [ajoutee, setAjoutee] = React.useState<string | null>(null);
  const boutonAjouter = React.useRef<HTMLButtonElement>(null);
  const complet = parties.length >= max;

  function renommer(id: string, titre: string) {
    onChange(parties.map((p) => (p.id === id ? { ...p, titre } : p)));
  }

  function ajouterApres(index: number) {
    if (complet) return;
    const partie = nouvellePartie();
    setAjoutee(partie.id);
    const propres = parties.map((p) => ({ ...p, titre: nettoyerTitrePartie(p.titre) }));
    onChange([...propres.slice(0, index + 1), partie, ...propres.slice(index + 1)]);
  }

  function deplacer(index: number, vers: number) {
    const ordre = [...parties];
    const [partie] = ordre.splice(index, 1);
    ordre.splice(vers, 0, partie);
    onChange(ordre);
  }

  return (
    <div className="space-y-3">
      <ol className="space-y-2" aria-label="Chapitres du plan">
        {parties.map((partie, i) => {
          const nom = partie.titre.trim() || `chapitre ${i + 1}`;
          return (
            <li key={partie.id} className="flex items-center gap-1">
              <span className="w-6 shrink-0 text-sm text-muted-foreground" aria-hidden="true">
                {i + 1}.
              </span>
              <Input
                value={partie.titre}
                disabled={disabled}
                maxLength={TITRE_PARTIE_MAX}
                autoFocus={partie.id === ajoutee}
                aria-label={`Titre du chapitre ${i + 1}`}
                placeholder={i === 0 ? "Cadre théorique" : "Titre du chapitre"}
                onChange={(e) => renommer(partie.id, e.target.value)}
                onBlur={() => {
                  const propre = nettoyerTitrePartie(partie.titre);
                  if (propre !== partie.titre) renommer(partie.id, propre);
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  if (partie.titre.trim()) ajouterApres(i);
                }}
              />
              {!disabled && (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Monter ${nom}`}
                    disabled={i === 0}
                    onClick={() => deplacer(i, i - 1)}
                  >
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Descendre ${nom}`}
                    disabled={i === parties.length - 1}
                    onClick={() => deplacer(i, i + 1)}
                  >
                    <ArrowDown className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Retirer ${nom}`}
                    onClick={async () => {
                      if (autoriserRetrait && !(await autoriserRetrait(partie))) return;
                      onChange(parties.filter((p) => p.id !== partie.id));
                      boutonAjouter.current?.focus();
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </>
              )}
            </li>
          );
        })}
      </ol>
      {!disabled && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            ref={boutonAjouter}
            type="button"
            variant="outline"
            size="sm"
            disabled={complet}
            onClick={() => ajouterApres(parties.length - 1)}
          >
            <Plus className="size-4" />
            Ajouter un chapitre
          </Button>
          <p className="text-xs text-muted-foreground">
            {complet
              ? `${pluriel(max)} au maximum.`
              : "Écrivez le titre sans son numéro : il suit l'ordre de la liste."}
          </p>
        </div>
      )}
    </div>
  );
}
