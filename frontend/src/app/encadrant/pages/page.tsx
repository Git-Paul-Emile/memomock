"use client";

import * as React from "react";
import { Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { DialoguePage } from "@/components/pages/dialogue-page";
import { Chargement } from "@/components/shared/chargement";
import { InfoBulle } from "@/components/shared/info-bulle";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useEncadrant } from "@/context/auth-context";
import { useConfirmation } from "@/context/confirmation-context";
import { useApiResource } from "@/hooks/use-api-resource";
import { useInvalidation } from "@/hooks/use-donnees";
import { categoriesDePages, grouperParCategorie } from "@/lib/pages/bibliotheque";
import {
  chargerPages,
  modifierPage,
  restaurerPagesParDefaut,
  supprimerPage,
} from "@/lib/pages/service";
import type { PageStandard } from "@/types";

export default function PagesStandardPage() {
  const encadrant = useEncadrant();
  const invalider = useInvalidation();
  const confirmer = useConfirmation();
  const {
    data: pages,
    isLoading,
    error,
  } = useApiResource(["pages-standard", encadrant.id], () => chargerPages(encadrant.id));
  const [edition, setEdition] = React.useState<{ page: PageStandard | null } | null>(null);

  if (isLoading) return <Chargement />;
  if (error || !pages) return <p className="text-sm text-destructive">{error}</p>;

  const groupes = grouperParCategorie(pages);

  async function supprimer(page: PageStandard) {
    const ok = await confirmer({
      titre: "Supprimer cette page ?",
      description: `« ${page.titre} » ne sera plus proposée dans les nouveaux profils. Les profils existants gardent leur livrable.`,
      action: "Supprimer",
      destructive: true,
    });
    if (!ok) return;
    await supprimerPage(page);
    await invalider();
    toast.success("Page supprimée.");
  }

  async function basculerObligation(page: PageStandard, obligatoire: boolean) {
    await modifierPage(page, { ...page, obligatoireParDefaut: obligatoire });
    await invalider();
  }

  async function restaurer() {
    const n = await restaurerPagesParDefaut(encadrant.id);
    await invalider();
    toast.success(
      n === 0
        ? "Toutes les pages par défaut sont déjà présentes."
        : `${n} page${n > 1 ? "s" : ""} restaurée${n > 1 ? "s" : ""}.`
    );
  }

  return (
    <div>
      <PageHeader
        title="Pages standard"
        description="Les parties attendues d'un mémoire. Les pages de la bibliothèque sont déjà là ; vous pouvez les adapter, en supprimer et créer les vôtres. L'interrupteur rend une page obligatoire par défaut. Dans un profil pédagogique, chaque page sélectionnée devient un livrable."
        actions={
          <>
            <Button variant="outline" onClick={restaurer}>
              <RotateCcw className="size-4" />
              Restaurer les pages par défaut
            </Button>
            <Button onClick={() => setEdition({ page: null })}>
              <Plus className="size-4" />
              Nouvelle page
            </Button>
          </>
        }
      />
      {pages.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Aucune page. Restaurez les pages par défaut ou créez-en une.
        </p>
      ) : (
        <div className="space-y-6">
          {groupes.map(([categorie, liste]) => (
            <Card key={categorie}>
              <CardHeader>
                <CardTitle className="text-base">{categorie}</CardTitle>
                <CardDescription>
                  {liste.length} page{liste.length > 1 ? "s" : ""}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {liste.map((page) => (
                    <li
                      key={page.id}
                      className="flex flex-wrap items-start justify-between gap-3 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <p className="font-medium">{page.titre}</p>
                          <InfoBulle sujet={page.titre}>
                            <p className="font-semibold">
                              {page.obligatoireParDefaut ? "Obligatoire" : "Facultative"} par défaut
                            </p>
                            <p className="mt-1">
                              {page.modele
                                ? "Page de la bibliothèque : présence et contenu attendu vérifiés automatiquement."
                                : "Page créée par vous : présence vérifiée d'après son titre ; les règles de langue et vos options s'y appliquent."}
                            </p>
                          </InfoBulle>
                        </div>
                        {page.description && (
                          <p className="mt-1 text-sm text-muted-foreground">{page.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Modifier ${page.titre}`}
                          onClick={() => setEdition({ page })}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Supprimer ${page.titre}`}
                          onClick={() => supprimer(page)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                        <Switch
                          className="ml-2"
                          checked={page.obligatoireParDefaut}
                          aria-label={`${page.titre} obligatoire`}
                          title={page.obligatoireParDefaut ? "Obligatoire" : "Facultative"}
                          onCheckedChange={(v) => basculerObligation(page, v)}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {edition && (
        <DialoguePage
          key={edition.page?.id ?? "nouvelle"}
          encadrantId={encadrant.id}
          page={edition.page}
          ouvert
          categories={categoriesDePages(pages)}
          onFermer={() => setEdition(null)}
          onEnregistre={invalider}
        />
      )}
    </div>
  );
}
