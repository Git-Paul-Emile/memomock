"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useModifications } from "@/context/modifications-context";
import { apiPatch } from "@/lib/api";
import { calendrierDepuisSaisie, lignesCalendrier } from "@/lib/calendrier";
import type { Classe, ProfilPedagogique } from "@/types";

/** Dates limites d'une classe : modifiables à tout moment, même après des dépôts. */
export function CalendrierClasse({
  classe,
  profil,
  onChange,
}: {
  classe: Classe;
  profil: ProfilPedagogique | undefined;
  onChange: () => Promise<unknown>;
}) {
  const [saisie, setSaisie] = React.useState<Record<string, string>>(classe.echeances ?? {});
  const [envoi, setEnvoi] = React.useState(false);
  const lignes = profil ? lignesCalendrier(profil) : [];
  const enregistre = calendrierDepuisSaisie(classe.echeances ?? {}, lignes);
  const nouveau = calendrierDepuisSaisie(saisie, lignes);
  const modifie = lignes.some(({ cle }) => enregistre[cle] !== nouveau[cle]);
  useModifications(modifie);
  if (!profil) {
    return (
      <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
        Associez d&apos;abord un profil à la classe : c&apos;est lui qui définit les livrables à
        dater.
      </p>
    );
  }

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    setEnvoi(true);
    try {
      await apiPatch<Classe>("classes", classe.id, { echeances: nouveau });
      toast.success("Calendrier enregistré : les étudiants voient les nouvelles dates.");
      await onChange();
    } catch {
      toast.error("Le calendrier n'a pas été enregistré. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Dates limites</CardTitle>
        <CardDescription>
          Facultatives, et modifiables à tout moment. Après sa date, un livrable non déposé est
          signalé « En retard » ; l&apos;étudiant peut toujours le déposer ou passer au suivant.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={enregistrer} className="space-y-4">
          <ol className="divide-y rounded-md border">
            {lignes.map(({ cle, nom, precision }) => (
              <li
                key={cle}
                className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <Label htmlFor={`date-${cle}`} className="flex-col items-start gap-0.5">
                  {nom}
                  {precision && (
                    <span className="text-xs font-normal text-muted-foreground">{precision}</span>
                  )}
                </Label>
                <Input
                  id={`date-${cle}`}
                  type="date"
                  // Bornes larges : elles évitent une année mal tapée (« 0027 »).
                  min="2020-01-01"
                  max="2099-12-31"
                  value={saisie[cle] ?? ""}
                  onChange={(e) => setSaisie({ ...saisie, [cle]: e.target.value })}
                  className="sm:w-44"
                />
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!modifie || envoi}>
              {envoi && <Loader2 className="size-4 animate-spin" />}
              Enregistrer le calendrier
            </Button>
            {modifie && !envoi && (
              <p className="text-sm text-muted-foreground">Modifications non enregistrées.</p>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
