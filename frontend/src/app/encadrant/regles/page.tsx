"use client";

import * as React from "react";
import { Search } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { BadgesRegle } from "@/components/regles/fiche-regle";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ORDRE_CATEGORIES, reglesParCategorie } from "@/lib/regles/bibliotheque";
import { LIBELLES_CATEGORIE } from "@/types";

export default function BibliothequeReglesPage() {
  const [recherche, setRecherche] = React.useState("");
  const groupes = reglesParCategorie();
  const terme = recherche.trim().toLowerCase();

  return (
    <div>
      <PageHeader
        title="Bibliothèque des règles"
        description="Règles standard disponibles pour composer vos profils pédagogiques. Les règles de structure définissent les livrables suivis dans le Kanban."
      />
      <div className="relative mb-6 sm:w-80">
        <Search
          className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder="Rechercher une règle"
          aria-label="Rechercher une règle"
          className="pl-8"
        />
      </div>
      <div className="space-y-6">
        {ORDRE_CATEGORIES.map((categorie) => {
          const regles = groupes[categorie].filter(
            (r) =>
              !terme || `${r.libelle} ${r.description} ${r.critere}`.toLowerCase().includes(terme)
          );
          if (regles.length === 0) return null;
          return (
            <Card key={categorie}>
              <CardHeader>
                <CardTitle className="text-base">{LIBELLES_CATEGORIE[categorie]}</CardTitle>
                <CardDescription>
                  {regles.length} règle{regles.length > 1 ? "s" : ""}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {regles.map((r) => (
                    <li key={r.id} className="py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium">{r.libelle}</p>
                        <BadgesRegle regle={r} />
                      </div>
                      <p className="mt-1 text-sm">{r.description}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        <span className="font-medium">Contrôle : </span>
                        {r.critere}
                      </p>
                      {r.options && (
                        <p className="mt-1 text-sm text-muted-foreground">
                          <span className="font-medium">Au choix : </span>
                          {r.options.join(", ")}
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
