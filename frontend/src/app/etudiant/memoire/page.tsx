"use client";

import Link from "next/link";
import { BookOpen, FileDown, FileUp, Pencil } from "lucide-react";

import { Chargement } from "@/components/shared/chargement";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Avancement } from "@/components/suivi/avancement";
import { BandeauMemoire } from "@/components/suivi/bandeau-memoire";
import { ListeLivrables } from "@/components/suivi/liste-livrables";
import { Button } from "@/components/ui/button";
import { useEtudiant } from "@/context/auth-context";
import { useSuiviEtudiant } from "@/hooks/use-donnees";
import { usePreparationMemoire } from "@/hooks/use-preparation-memoire";

/** Point d'entrée de l'étudiant : son thème et tout son mémoire, dans l'ordre. */
export default function MonMemoirePage() {
  const etudiant = useEtudiant();
  const { data, isLoading, error } = useSuiviEtudiant(etudiant.id);
  const aPreparer = usePreparationMemoire(data);

  if (isLoading || aPreparer) return <Chargement />;
  if (error || !data)
    return (
      <p className="text-sm text-destructive">{error ?? "Impossible de charger votre mémoire."}</p>
    );
  const { profil } = data;

  return (
    <div>
      <PageHeader
        title="Mon mémoire"
        description={`${data.classe.nom}${data.groupe ? ` · ${data.groupe.nom}` : ""}`}
        actions={
          profil && (
            <Button asChild>
              <Link href="/etudiant/depot">
                <FileUp className="size-4" />
                Déposer un document
              </Link>
            </Button>
          )
        }
      />
      <BandeauMemoire suivi={data} />
      {profil ? (
        <div className="space-y-6">
          <Avancement
            suivi={{ ...data, profil }}
            action={
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" asChild>
                  <Link href="/etudiant/document">
                    <FileDown className="size-4" />
                    Document de départ
                  </Link>
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/etudiant/memoire/plan">
                    <Pencil className="size-4" />
                    Modifier le thème et le plan
                  </Link>
                </Button>
              </div>
            }
          />
          <ListeLivrables suivi={{ ...data, profil }} />
        </div>
      ) : (
        <EmptyState
          icon={BookOpen}
          title="Aucun profil pédagogique associé à votre classe"
          description="Votre encadreur doit associer un profil à la classe avant que vous puissiez préparer et déposer votre mémoire."
        />
      )}
    </div>
  );
}
