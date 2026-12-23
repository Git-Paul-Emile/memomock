"use client";

import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { comparerAnalyses, type Ecart } from "@/lib/analyse/comparaison";
import { optionParId } from "@/lib/regles/bibliotheque";
import { nomLivrable } from "@/lib/regles/profil";
import { REGLE_PAGE, type Analyse, type ProfilPedagogique } from "@/types";

function nomOption(e: Ecart): string {
  if (e.regleId === REGLE_PAGE) return "Page attendue";
  return (e.apres[0] ?? e.avant[0])?.libelle ?? optionParId(e.regleId)?.libelle ?? e.regleId;
}

function Liste({
  titre,
  ecarts,
  profil,
  vide,
}: {
  titre: string;
  ecarts: Ecart[];
  profil: ProfilPedagogique;
  vide: string;
}) {
  return (
    <section>
      <h4 className="mb-2 text-sm font-semibold">
        {titre} ({ecarts.length})
      </h4>
      {ecarts.length === 0 ? (
        <p className="text-sm text-muted-foreground">{vide}</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {ecarts.map((e) => (
            <li key={`${e.regleId}|${e.livrableId}`}>
              <span className="font-medium">{nomOption(e)}</span>
              <span className="text-muted-foreground"> — {nomLivrable(profil, e.livrableId)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Comparaison des résultats de deux analyses successives (MVP, point 7.2). */
export function ComparaisonAnalyses({
  avant,
  apres,
  profil,
  numeros,
  onFermer,
}: {
  avant: Analyse;
  apres: Analyse;
  profil: ProfilPedagogique;
  numeros: [number, number];
  onFermer: () => void;
}) {
  const c = comparerAnalyses(avant, apres);
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="text-base">
            Évolution de v{numeros[0]} à v{numeros[1]}
          </CardTitle>
          <CardDescription>
            Par règle et par livrable. Les parties non réanalysées ne sont pas comptées comme
            corrigées.
          </CardDescription>
        </div>
        <Button variant="ghost" size="icon" onClick={onFermer} aria-label="Fermer la comparaison">
          <X className="size-4" />
        </Button>
      </CardHeader>
      <CardContent className="grid gap-6 md:grid-cols-3">
        <Liste
          titre="Corrigées"
          ecarts={c.corrigees}
          profil={profil}
          vide="Aucune correction constatée."
        />
        <Liste
          titre="Toujours à corriger"
          ecarts={c.persistantes}
          profil={profil}
          vide="Aucune erreur persistante."
        />
        <Liste
          titre="Nouvelles erreurs"
          ecarts={c.nouvelles}
          profil={profil}
          vide="Aucune nouvelle erreur."
        />
      </CardContent>
    </Card>
  );
}
