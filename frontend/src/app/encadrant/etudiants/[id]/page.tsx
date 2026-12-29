"use client";

import { use } from "react";
import Link from "next/link";
import { ArrowLeft, FolderKanban } from "lucide-react";

import { Chargement } from "@/components/shared/chargement";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ActiviteEtudiant } from "@/components/suivi/activite-etudiant";
import { SuiviCommentaires } from "@/components/suivi/suivi-commentaires";
import { HistoriqueVersions } from "@/components/suivi/historique-versions";
import { VueSuivi } from "@/components/suivi/vue-suivi";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEncadrant } from "@/context/auth-context";
import { useEspaceEncadrant, useSuiviEtudiant } from "@/hooks/use-donnees";

export default function DetailEtudiantPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const encadrant = useEncadrant();
  const espace = useEspaceEncadrant(encadrant);
  const autorise = espace.data?.etudiants.some((e) => e.id === id) ?? false;
  const suivi = useSuiviEtudiant(autorise ? id : undefined);

  if (espace.isLoading || (autorise && suivi.isLoading)) return <Chargement />;
  if (!autorise) {
    return (
      <p className="text-sm text-destructive">Cet étudiant ne fait pas partie de vos classes.</p>
    );
  }
  if (suivi.error || !suivi.data)
    return <p className="text-sm text-destructive">{suivi.error ?? "Chargement impossible."}</p>;
  const data = suivi.data;

  return (
    <div>
      <Button variant="ghost" size="sm" className="mb-2 -ml-2" asChild>
        <Link href="/encadrant/etudiants">
          <ArrowLeft className="size-4" />
          Tous les étudiants
        </Link>
      </Button>
      <PageHeader
        title={`${data.etudiant.prenom} ${data.etudiant.nom}`}
        description={`${data.classe.nom}${data.groupe ? ` · ${data.groupe.nom}` : ""} · ${data.etudiant.email}`}
      />
      {!data.profil ? (
        <EmptyState
          icon={FolderKanban}
          title="Classe sans profil pédagogique"
          description="Associez un profil à la classe pour démarrer le suivi."
        />
      ) : (
        <Tabs defaultValue="kanban">
          <TabsList className="flex-wrap">
            <TabsTrigger value="kanban">Kanban</TabsTrigger>
            <TabsTrigger value="commentaires">
              Commentaires ({data.commentaires.length})
            </TabsTrigger>
            <TabsTrigger value="versions">Versions et analyses ({data.depots.length})</TabsTrigger>
            <TabsTrigger value="activite">Activité</TabsTrigger>
          </TabsList>
          <TabsContent value="kanban" className="mt-4">
            <VueSuivi
              suivi={{ ...data, profil: data.profil }}
              lienAnalyse={(analyseId, livrableId) =>
                `/encadrant/etudiants/${id}/analyses/${analyseId}?livrable=${encodeURIComponent(livrableId)}`
              }
              lienTexte={(depotId, livrableId) =>
                `/encadrant/etudiants/${id}/textes/${depotId}?livrable=${encodeURIComponent(livrableId)}`
              }
            />
          </TabsContent>
          <TabsContent value="commentaires" className="mt-4">
            <SuiviCommentaires
              suivi={data}
              encadrant
              lienTexte={(depotId) => `/encadrant/etudiants/${id}/textes/${depotId}`}
            />
          </TabsContent>
          <TabsContent value="versions" className="mt-4">
            {data.depots.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun dépôt pour le moment.</p>
            ) : (
              <HistoriqueVersions
                depots={data.depots}
                analyses={data.analyses}
                etats={data.etats}
                profil={data.profil}
                lienAnalyse={(analyseId) => `/encadrant/etudiants/${id}/analyses/${analyseId}`}
                lienTexte={(depotId) => `/encadrant/etudiants/${id}/textes/${depotId}`}
                // L'encadreur consulte : il ne valide ni ne relance rien (MVP).
                peutRelancer={false}
                onChange={suivi.refetch}
              />
            )}
          </TabsContent>
          <TabsContent value="activite" className="mt-4">
            <ActiviteEtudiant suivi={data} encadrant />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
