"use client";

import Link from "next/link";
import { ArrowLeft, Info } from "lucide-react";

import { Chargement } from "@/components/shared/chargement";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiGet } from "@/lib/api";
import { nomLivrable } from "@/lib/regles/profil";
import { formatDateTime } from "@/lib/utils";
import type { Analyse, ContenuDepot, Depot, ProfilPedagogique } from "@/types";

import { ResultatsAnalyse } from "./resultats-analyse";

/**
 * Détail d'une analyse. `etudiantAutorise` : identifiant de l'étudiant dont l'utilisateur peut
 * voir le travail ; toute autre analyse est refusée (confidentialité entre étudiants).
 */
export function DetailAnalyse({
  analyseId,
  etudiantAutorise,
  livrableActif,
  retour,
}: {
  analyseId: string;
  etudiantAutorise: (etudiantId: string) => boolean;
  livrableActif: string | null;
  retour: { href: string; libelle: string };
}) {
  const { data, isLoading, error } = useApiResource(["analyse", analyseId], async () => {
    const analyse = await apiGet<Analyse>("analyses", analyseId);
    if (!etudiantAutorise(analyse.etudiantId))
      throw new Error("Vous n'avez pas accès à cette analyse.");
    const depot = await apiGet<Depot>("depots", analyse.depotId);
    const [profil, contenu] = await Promise.all([
      apiGet<ProfilPedagogique>("profils", depot.profilId),
      apiGet<ContenuDepot>("contenus-depots", depot.id).catch(() => null),
    ]);
    return { analyse, depot, profil, texte: contenu?.texte ?? null };
  });

  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Analyse introuvable."}</p>;
  const { analyse, depot, profil, texte } = data;
  const nonEvaluees = analyse.resultats.filter((r) => r.statut === "non_evaluee").length;

  return (
    <div>
      <Button variant="ghost" size="sm" className="mb-2 -ml-2" asChild>
        <Link href={retour.href}>
          <ArrowLeft className="size-4" />
          {retour.libelle}
        </Link>
      </Button>
      <PageHeader
        title={`Analyse de la version ${depot.numero}`}
        description={`${depot.type === "complet" ? "Document complet" : `Dépôt partiel : ${nomLivrable(profil, depot.livrableId ?? "")}`} · ${depot.nomFichier} · ${formatDateTime(analyse.createdAt)}`}
        actions={
          <Badge variant="outline">
            {analyse.source === "gemini"
              ? `IA Gemini${analyse.modele ? ` (${analyse.modele})` : ""}`
              : "Contrôles locaux"}
          </Badge>
        }
      />
      {(analyse.source === "locale" && nonEvaluees > 0) || depot.format === "pdf" ? (
        <div className="mb-4 flex gap-2 rounded-md border bg-muted/40 p-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="space-y-1">
            {analyse.source === "locale" && nonEvaluees > 0 && (
              <p>
                {`L'IA n'était pas disponible : ${nonEvaluees} règle${nonEvaluees > 1 ? "s n'ont" : " n'a"} pas pu être évaluée${nonEvaluees > 1 ? "s" : ""} (orthographe, rigueur…). Elles ne bloquent pas le livrable ; une nouvelle analyse pourra les évaluer. Les détections automatiques n'ont pas pu être confirmées par l'IA : un faux positif reste possible.`}
              </p>
            )}
            {depot.format === "pdf" && (
              <p>
                Fichier PDF : la mise en page (police, marges, interligne, alignement) est mesurée à
                partir de la position du texte. Ce sont des estimations, contrôlées avec une
                tolérance plus large ; la hiérarchie des titres n&apos;est contrôlée que sur un
                .docx.
              </p>
            )}
          </div>
        </div>
      ) : null}
      <ResultatsAnalyse
        analyse={analyse}
        profil={profil}
        texte={texte}
        livrableActif={livrableActif}
      />
    </div>
  );
}
