"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { optionParId } from "@/lib/regles/bibliotheque";
import { consigneRegle } from "@/lib/regles/consignes";
import { cn } from "@/lib/utils";
import { LIBELLES_REGLE, type ProfilPedagogique } from "@/types";

/**
 * Ce qui est attendu de l'étudiant : les pages à rédiger et, pour chaque règle appliquée, les
 * consignes détaillées avec les valeurs choisies par l'encadreur.
 */
export function ConsignesProfil({ profil }: { profil: ProfilPedagogique }) {
  const [ouvert, setOuvert] = React.useState(false);
  const livrables = [...profil.livrables].sort((a, b) => a.ordre - b.ordre);
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle className="text-base">Consignes du mémoire</CardTitle>
          <CardDescription>
            {livrables.length} page{livrables.length > 1 ? "s" : ""} attendue
            {livrables.length > 1 ? "s" : ""} · {profil.regles.length} règle
            {profil.regles.length > 1 ? "s" : ""} appliquée{profil.regles.length > 1 ? "s" : ""}
          </CardDescription>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          aria-expanded={ouvert}
          aria-controls="consignes-detail"
          onClick={() => setOuvert((o) => !o)}
        >
          <ChevronDown className={cn("size-4 transition-transform", ouvert && "rotate-180")} />
          {ouvert ? "Masquer" : "Afficher"}
        </button>
      </CardHeader>
      {ouvert && (
        <CardContent id="consignes-detail" className="space-y-6 text-sm">
          <section>
            <h3 className="mb-2 font-semibold">Pages attendues</h3>
            <ul className="space-y-2">
              {livrables.map((l) => (
                <li key={l.id}>
                  <span className="font-medium">{l.nom}</span>{" "}
                  <Badge variant={l.obligatoire ? "default" : "outline"}>
                    {l.obligatoire ? "Obligatoire" : "Facultative"}
                  </Badge>
                  {l.description && <p className="text-muted-foreground">{l.description}</p>}
                </li>
              ))}
            </ul>
          </section>
          {profil.regles.map((r) => (
            <section key={r.regleId}>
              <h3 className="mb-2 font-semibold">{LIBELLES_REGLE[r.regleId]}</h3>
              <ul className="list-inside list-disc space-y-1">
                {r.options.map((s) => {
                  const option = optionParId(s.optionId);
                  if (!option) return null;
                  return (
                    <li key={s.optionId}>
                      <span className="font-medium">{option.libelle} : </span>
                      {consigneRegle(option, s.parametres, profil.niveau)}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </CardContent>
      )}
    </Card>
  );
}
