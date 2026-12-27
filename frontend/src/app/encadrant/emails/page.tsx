"use client";

import * as React from "react";
import { Mail, Search } from "lucide-react";

import { Chargement } from "@/components/shared/chargement";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Input } from "@/components/ui/input";
import { useEncadrant } from "@/context/auth-context";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiFind } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { EmailSimule } from "@/types";

function Emails() {
  const encadrant = useEncadrant();
  const [recherche, setRecherche] = React.useState("");
  const { data, isLoading, error } = useApiResource(["emails", encadrant.id], () =>
    apiFind<EmailSimule>("emails", {
      expediteurId: encadrant.id,
      _sort: "createdAt",
      _order: "desc",
    })
  );
  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;
  const terme = recherche.trim().toLowerCase();
  const emails = data.filter(
    (e) => !terme || `${e.destinataire} ${e.objet}`.toLowerCase().includes(terme)
  );

  return (
    <div>
      <PageHeader
        title="E-mails envoyés"
        description="Simulation : dans cette version, aucun e-mail n'est réellement envoyé. Voici les messages qui l'auraient été."
      />
      {data.length === 0 ? (
        <EmptyState
          icon={Mail}
          title="Aucun e-mail"
          description="Les identifiants envoyés à vos étudiants, à leur ajout ou lors d'un import, apparaîtront ici."
        />
      ) : (
        <>
          <div className="relative mb-4 sm:w-80">
            <Search
              className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Destinataire ou objet"
              aria-label="Rechercher un e-mail"
              className="pl-8"
            />
          </div>
          {emails.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Aucun e-mail ne correspond à cette recherche.
            </p>
          )}
          <ul className="space-y-2">
            {emails.map((e) => (
              <li key={e.id}>
                <details className="group rounded-md border bg-card">
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3 text-sm">
                    <span>
                      <span className="font-medium">{e.destinataire}</span>
                      <span className="text-muted-foreground"> — {e.objet}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(e.createdAt)}
                    </span>
                  </summary>
                  <pre className="whitespace-pre-wrap border-t p-3 font-sans text-sm">
                    {e.corps}
                  </pre>
                </details>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export default function EmailsPage() {
  return <Emails />;
}
