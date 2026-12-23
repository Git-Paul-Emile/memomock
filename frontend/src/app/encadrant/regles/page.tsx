"use client";

import * as React from "react";
import { Search } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { BadgesRegle } from "@/components/regles/fiche-regle";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { REGLES_PRINCIPALES, optionsParRegle } from "@/lib/regles/bibliotheque";
import { LIBELLES_REGLE } from "@/types";

export default function BibliothequeReglesPage() {
  const [recherche, setRecherche] = React.useState("");
  const groupes = optionsParRegle();
  const terme = recherche.trim().toLowerCase();

  return (
    <div>
      <PageHeader
        title="Bibliothèque des règles"
        description="Les quatre règles applicables au contenu du mémoire et leurs options. Dans un profil pédagogique, vous activez les règles, choisissez les options et leurs valeurs ; chaque option devient une consigne pour l'étudiant."
      />
      <div className="relative mb-6 sm:w-80">
        <Search
          className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder="Rechercher une option"
          aria-label="Rechercher une option"
          className="pl-8"
        />
      </div>
      <div className="space-y-6">
        {REGLES_PRINCIPALES.map(({ id, description }) => {
          const options = groupes[id].filter(
            (o) =>
              !terme || `${o.libelle} ${o.description} ${o.consigne}`.toLowerCase().includes(terme)
          );
          if (terme && options.length === 0) return null;
          return (
            <Card key={id}>
              <CardHeader>
                <CardTitle className="text-base">{LIBELLES_REGLE[id]}</CardTitle>
                <CardDescription>
                  {description} {groupes[id].length} options.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {options.map((o) => (
                    <li key={o.id} className="py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium">{o.libelle}</p>
                        <BadgesRegle regle={o} />
                      </div>
                      <p className="mt-1 text-sm">{o.description}</p>
                      {o.parametres && (
                        <p className="mt-1 text-sm text-muted-foreground">
                          <span className="font-medium">Paramètres : </span>
                          {o.parametres.map((p) => p.libelle).join(", ")}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
