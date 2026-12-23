"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";

import { DescriptionChoix } from "@/components/regles/fiche-regle";
import { InfoBulle } from "@/components/shared/info-bulle";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { choixDecrits, consigneRegle } from "@/lib/regles/consignes";
import { libelleRegle, optionEnregistree } from "@/lib/regles/profil";
import { cn } from "@/lib/utils";
import type { ProfilPedagogique } from "@/types";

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
                  <span className="flex items-center gap-1">
                    <span className="font-medium">{l.nom}</span>
                    <InfoBulle sujet={l.nom}>
                      {l.obligatoire
                        ? "Obligatoire : compte dans votre avancement."
                        : "Facultative : suivie, mais pas exigée."}
                    </InfoBulle>
                  </span>
                  {l.description && <p className="text-muted-foreground">{l.description}</p>}
                </li>
              ))}
            </ul>
          </section>
          {profil.regles.map((r) => (
            <section key={r.regleId}>
              <h3 className="mb-2 font-semibold">{libelleRegle(r)}</h3>
              <ul className="list-inside list-disc space-y-1">
                {r.options.map((s) => {
                  const option = optionEnregistree(s, r.regleId);
                  if (!option) return null;
                  return (
                    <li key={s.optionId}>
                      <span className="font-medium">{option.libelle} : </span>
                      {consigneRegle(option, s.parametres, profil.niveau)}
                      {choixDecrits(option, s.parametres, profil.niveau).map((c) => (
                        <div key={c.valeur} className="mt-1 mb-2 ml-5">
                          <DescriptionChoix choix={c} />
                        </div>
                      ))}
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
