"use client";

import Link from "next/link";
import { ArrowLeft, FileText, Info } from "lucide-react";

import { Chargement } from "@/components/shared/chargement";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiFind, apiGet } from "@/lib/api";
import { positionDans } from "@/lib/commentaires";
import { avecChapitres, nomLivrable } from "@/lib/regles/profil";
import { formatDateTime } from "@/lib/utils";
import type { Analyse, Commentaire, ContenuDepot, Depot, ProfilPedagogique } from "@/types";

import { ResultatsAnalyse } from "./resultats-analyse";

/**
 * Détail d'une analyse. `etudiantAutorise` : identifiant de l'étudiant dont l'utilisateur peut
 * voir le travail ; toute autre analyse est refusée (confidentialité entre étudiants).
 */
export function DetailAnalyse({
  analyseId,
  etudiantAutorise,
  livrableActif,
  lienTexte,
  retour,
}: {
  analyseId: string;
  etudiantAutorise: (etudiantId: string) => boolean;
  livrableActif: string | null;
  lienTexte: (depotId: string) => string;
  retour: { href: string; libelle: string };
}) {
  const { data, isLoading, error } = useApiResource(["analyse", analyseId], async () => {
    const analyse = await apiGet<Analyse>("analyses", analyseId);
    if (!etudiantAutorise(analyse.etudiantId))
      throw new Error("Vous n'avez pas accès à cette analyse.");
    const depot = await apiGet<Depot>("depots", analyse.depotId);
    const [profil, contenu, commentaires] = await Promise.all([
      apiGet<ProfilPedagogique>("profils", depot.profilId),
      apiGet<ContenuDepot>("contenus-depots", depot.id).catch(() => null),
      apiFind<Commentaire>("commentaires", { etudiantId: depot.etudiantId }),
    ]);
    // Les chapitres tels qu'ils étaient au moment du dépôt.
    return {
      analyse,
      depot,
      profil: avecChapitres(profil, depot.parties ?? []),
      texte: contenu?.texte ?? null,
      commentaires: commentaires.filter((c) => positionDans(c, depot.id)),
    };
  });

  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Analyse introuvable."}</p>;
  const { analyse, depot, profil, texte, commentaires } = data;
  const inchangees = new Set(analyse.resultats.filter((r) => r.repris).map((r) => r.livrableId))
    .size;
  const enAttente = analyse.resultats.filter((r) => r.enAttenteIa).length;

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
          <>
            <Badge variant="outline">
              {analyse.source === "gemini"
                ? `IA Gemini${analyse.modele ? ` (${analyse.modele})` : ""}`
                : "Contrôles locaux"}
            </Badge>
            <Button variant="outline" size="sm" asChild>
              <Link href={lienTexte(depot.id)}>
                <FileText className="size-4" />
                Lire le texte
              </Link>
            </Button>
          </>
        }
      />
      {enAttente > 0 || depot.format === "pdf" ? (
        <div className="mb-4 flex gap-2 rounded-md border bg-muted/40 p-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="space-y-1">
            {enAttente > 0 && (
              <p>
                {`Vérification incomplète : ${analyse.source === "locale" ? "l'IA n'était pas disponible" : "l'IA n'a pas tout évalué"}. ${enAttente} contrôle${enAttente > 1 ? "s restent" : " reste"} à faire. En attendant, un livrable sans erreur reste « Déposé ». L'étudiant peut relancer l'analyse depuis « Versions et analyses ».`}
                {analyse.source === "locale" &&
                  " Les erreurs repérées automatiquement n'ont pas été confirmées par l'IA : un faux positif reste possible."}
              </p>
            )}
            {depot.format === "pdf" && (
              <p>
                Ancien dépôt PDF : sa mise en page a été estimée et il ne peut plus être réanalysé.
                Déposez le fichier Word (.docx) pour un contrôle complet.
              </p>
            )}
          </div>
        </div>
      ) : null}
      {inchangees > 0 && (
        <p className="mb-4 text-sm text-muted-foreground">
          {`${inchangees} partie${inchangees > 1 ? "s" : ""} au texte inchangé : l'évaluation précédente de ${inchangees > 1 ? "leur" : "son"} contenu est conservée.`}
        </p>
      )}
      <ResultatsAnalyse
        analyse={analyse}
        profil={profil}
        texte={texte}
        commentaires={commentaires}
        lienTexte={lienTexte(depot.id)}
        livrableActif={livrableActif}
      />
    </div>
  );
}
