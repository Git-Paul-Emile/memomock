"use client";

import Link from "next/link";
import { FolderKanban, Upload } from "lucide-react";

import { Chargement } from "@/components/shared/chargement";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { BandeauMemoire } from "@/components/suivi/bandeau-memoire";
import { VueSuivi } from "@/components/suivi/vue-suivi";
import { Button } from "@/components/ui/button";
import { useEtudiant } from "@/context/auth-context";
import { useSuiviEtudiant } from "@/hooks/use-donnees";
import { usePreparationMemoire } from "@/hooks/use-preparation-memoire";

export default function MonSuiviPage() {
  const etudiant = useEtudiant();
  const { data, isLoading, error } = useSuiviEtudiant(etudiant.id);

  const aPreparer = usePreparationMemoire(data);

  if (isLoading || aPreparer) return <Chargement />;
  if (error || !data)
    return (
      <p className="text-sm text-destructive">{error ?? "Impossible de charger votre suivi."}</p>
    );

  return (
    <div>
      <PageHeader
        title="Mon suivi"
        description={`${data.classe.nom}${data.groupe ? ` · ${data.groupe.nom}` : ""} — l'état de chaque livrable est mis à jour automatiquement après chaque analyse.`}
        actions={
          data.profil && (
            <Button asChild>
              <Link href="/etudiant/depot">
                <Upload className="size-4" />
                Déposer un document
              </Link>
            </Button>
          )
        }
      />
      <BandeauMemoire suivi={data} />
      {data.profil ? (
        <VueSuivi
          suivi={{ ...data, profil: data.profil }}
          lienAnalyse={(analyseId, livrableId) =>
            `/etudiant/analyses/${analyseId}?livrable=${encodeURIComponent(livrableId)}`
          }
          lienTexte={(depotId, livrableId) =>
            `/etudiant/textes/${depotId}?livrable=${encodeURIComponent(livrableId)}`
          }
          lienDepot={(livrableId) => `/etudiant/depot?livrable=${encodeURIComponent(livrableId)}`}
        />
      ) : (
        <EmptyState
          icon={FolderKanban}
          title="Aucun profil pédagogique associé à votre classe"
          description="Votre encadreur doit associer un profil à la classe avant que vous puissiez déposer votre travail."
        />
      )}
    </div>
  );
}
