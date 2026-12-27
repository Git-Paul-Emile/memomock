"use client";

import * as React from "react";
import { Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { DialogueOption } from "@/components/regles/dialogue-option";
import { DialogueOptionStandard } from "@/components/regles/dialogue-option-standard";
import { DialogueRegle } from "@/components/regles/dialogue-regle";
import { DescriptionChoix, InfoVerification } from "@/components/regles/fiche-regle";
import { Chargement } from "@/components/shared/chargement";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEncadrant } from "@/context/auth-context";
import { useConfirmation } from "@/context/confirmation-context";
import { useApiResource } from "@/hooks/use-api-resource";
import { useInvalidation } from "@/hooks/use-donnees";
import { ciblesPossibles, type CiblePage } from "@/lib/pages/bibliotheque";
import { chargerPages } from "@/lib/pages/service";
import type { OptionCatalogue, RegleCatalogue } from "@/lib/regles/catalogue";
import {
  chargerCatalogue,
  restaurerReglesParDefaut,
  supprimerOption,
  supprimerRegle,
  supprimerStandard,
} from "@/lib/regles/service";
import type { OptionEncadrant } from "@/types";

type Edition =
  | { type: "regle"; regle: RegleCatalogue | null }
  | { type: "option"; regle: RegleCatalogue; option: OptionEncadrant | null }
  | { type: "standard"; option: OptionCatalogue };

export default function MesReglesPage() {
  const encadrant = useEncadrant();
  const invalider = useInvalidation();
  const confirmer = useConfirmation();
  const { data, isLoading, error } = useApiResource(["mes-regles", encadrant.id], async () => {
    const [catalogue, pages] = await Promise.all([
      chargerCatalogue(encadrant.id),
      chargerPages(encadrant.id),
    ]);
    return { catalogue, pages: ciblesPossibles(pages) };
  });
  const [recherche, setRecherche] = React.useState("");
  const [onglet, setOnglet] = React.useState("standard");
  const [edition, setEdition] = React.useState<Edition | null>(null);

  if (isLoading) return <Chargement />;
  if (error || !data) return <p className="text-sm text-destructive">{error}</p>;

  const { catalogue, pages } = data;
  const terme = recherche.trim().toLowerCase();
  const correspond = (o: OptionCatalogue) =>
    !terme || `${o.libelle} ${o.description}`.toLowerCase().includes(terme);

  async function retirerOption(option: OptionCatalogue) {
    const ok = await confirmer({
      titre: "Supprimer cette option ?",
      description: `« ${option.libelle} » ne sera plus proposée. Les profils déjà enregistrés la gardent.${option.creation ? "" : " Vous pourrez la restaurer."}`,
      action: "Supprimer",
      destructive: true,
    });
    if (!ok) return;
    if (option.creation) await supprimerOption(option.creation);
    else await supprimerStandard(encadrant.id, option.id);
    await invalider();
    toast.success("Option supprimée.");
  }

  async function retirerRegle(regle: RegleCatalogue) {
    const ok = await confirmer({
      titre: "Supprimer cette règle ?",
      description: `« ${regle.libelle} » et ses options ne seront plus proposées. Les profils déjà enregistrés les gardent.${regle.creation ? "" : " Vous pourrez la restaurer."}`,
      action: "Supprimer",
      destructive: true,
    });
    if (!ok) return;
    if (regle.creation) await supprimerRegle(regle.creation);
    else await supprimerStandard(encadrant.id, regle.id);
    await invalider();
    toast.success("Règle supprimée.");
  }

  async function restaurer() {
    const n = await restaurerReglesParDefaut(encadrant.id);
    await invalider();
    toast.success(
      n === 0
        ? "Toutes les règles par défaut sont déjà présentes."
        : `${n} élément${n > 1 ? "s" : ""} restauré${n > 1 ? "s" : ""}.`
    );
  }

  const carte = (regle: RegleCatalogue) => {
    const options = regle.options.filter((o) => !o.masquee && correspond(o));
    return (
      <Card key={regle.id} data-regle={regle.id}>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="min-w-60 flex-1">
            <CardTitle className="text-base">{regle.libelle}</CardTitle>
            {regle.description && <CardDescription>{regle.description}</CardDescription>}
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              className="mr-1"
              aria-label={`Ajouter une option à ${regle.libelle}`}
              onClick={() => setEdition({ type: "option", regle, option: null })}
            >
              <Plus className="size-4" />
              Ajouter une option
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Modifier la règle ${regle.libelle}`}
              onClick={() => setEdition({ type: "regle", regle })}
            >
              <Pencil className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Supprimer la règle ${regle.libelle}`}
              onClick={() => retirerRegle(regle)}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {options.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aucune option : ajoutez-en une pour pouvoir utiliser cette règle dans un profil.
            </p>
          ) : (
            <ul className="divide-y">
              {options.map((o) => (
                <LigneOption
                  key={o.id}
                  option={o}
                  pages={pages}
                  onModifier={() =>
                    setEdition(
                      o.creation
                        ? { type: "option", regle, option: o.creation }
                        : { type: "standard", option: o }
                    )
                  }
                  onSupprimer={() => retirerOption(o)}
                />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    );
  };

  // Pendant une recherche, seules les règles ayant une option correspondante restent affichées.
  const visible = (r: RegleCatalogue) =>
    !r.masquee && (!terme || r.options.some((o) => !o.masquee && correspond(o)));
  const standard = catalogue.filter((r) => !r.creation && visible(r));
  const creees = catalogue.filter((r) => r.creation && visible(r));
  const aucun = (message: string) => (
    <p className="text-sm text-muted-foreground">
      {terme ? "Aucune option ne correspond à la recherche dans cet onglet." : message}
    </p>
  );

  return (
    <div>
      <PageHeader
        title="Mes règles"
        description="Les règles appliquées au contenu du mémoire. Les règles standard sont déjà là ; vous pouvez les adapter, en supprimer et créer les vôtres. Les profils existants ne changent pas tout seuls."
        actions={
          <>
            <Button variant="outline" onClick={restaurer}>
              <RotateCcw className="size-4" />
              Restaurer les règles par défaut
            </Button>
            <Button onClick={() => setEdition({ type: "regle", regle: null })}>
              <Plus className="size-4" />
              Nouvelle règle
            </Button>
          </>
        }
      />
      <Tabs value={onglet} onValueChange={setOnglet} className="gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="standard">Règles standard ({standard.length})</TabsTrigger>
            <TabsTrigger value="creees">Règles que j&apos;ai créées ({creees.length})</TabsTrigger>
          </TabsList>
          <div className="relative w-full sm:w-80">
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
        </div>
        <TabsContent value="standard" className="space-y-4">
          {standard.length === 0
            ? aucun("Aucune règle standard. Restaurez les règles par défaut pour les retrouver.")
            : standard.map(carte)}
        </TabsContent>
        <TabsContent value="creees" className="space-y-4">
          {creees.length === 0
            ? aucun(
                "Aucune pour l'instant. Pour une exigence proche d'une règle standard, ajoutez plutôt une option à cette règle."
              )
            : creees.map(carte)}
        </TabsContent>
      </Tabs>

      {edition?.type === "regle" && (
        <DialogueRegle
          encadrantId={encadrant.id}
          regle={edition.regle}
          onFermer={() => setEdition(null)}
          onEnregistre={async () => {
            await invalider();
            // Une nouvelle règle s'affiche dans l'onglet des règles créées.
            if (!edition.regle) setOnglet("creees");
          }}
        />
      )}
      {edition?.type === "option" && (
        <DialogueOption
          encadrantId={encadrant.id}
          regle={edition.regle}
          option={edition.option}
          pages={pages}
          onFermer={() => setEdition(null)}
          onEnregistre={invalider}
        />
      )}
      {edition?.type === "standard" && (
        <DialogueOptionStandard
          encadrantId={encadrant.id}
          option={edition.option}
          pages={pages}
          onFermer={() => setEdition(null)}
          onEnregistre={invalider}
        />
      )}
    </div>
  );
}

function LigneOption({
  option,
  pages,
  onModifier,
  onSupprimer,
}: {
  option: OptionCatalogue;
  pages: CiblePage[];
  onModifier: () => void;
  onSupprimer: () => void;
}) {
  const decrits = (option.parametres ?? []).flatMap((p) => p.choix.filter((c) => c.description));
  const mention = option.creation ? "Créée par vous" : option.modifiee ? "Adaptée par vous" : null;
  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1">
          <p className="font-medium">{option.libelle}</p>
          <InfoVerification option={option} pages={pages} />
          {mention && <span className="text-xs text-muted-foreground">{mention}</span>}
        </div>
        <p className="text-sm">{option.description}</p>
        {decrits.length > 0 ? (
          <div className="mt-2 space-y-2">
            {decrits.map((c) => (
              <DescriptionChoix key={c.valeur} choix={c} />
            ))}
          </div>
        ) : (
          option.parametres && (
            <p className="mt-1 text-sm text-muted-foreground">
              À régler dans le profil : {option.parametres.map((p) => p.libelle).join(", ")}
            </p>
          )
        )}
      </div>
      <div className="flex shrink-0 gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Modifier ${option.libelle}`}
          onClick={onModifier}
        >
          <Pencil className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Supprimer ${option.libelle}`}
          onClick={onSupprimer}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </li>
  );
}
