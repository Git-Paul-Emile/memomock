"use client";

import * as React from "react";
import { Eye, EyeOff, Pencil, Plus, Search, Trash2 } from "lucide-react";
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
import { useEncadrant } from "@/context/auth-context";
import { useConfirmation } from "@/context/confirmation-context";
import { useApiResource } from "@/hooks/use-api-resource";
import { useInvalidation } from "@/hooks/use-donnees";
import { chargerPages } from "@/lib/pages/service";
import type { OptionCatalogue, RegleCatalogue } from "@/lib/regles/catalogue";
import {
  chargerCatalogue,
  masquerOption,
  supprimerOption,
  supprimerRegle,
} from "@/lib/regles/service";
import type { OptionEncadrant, PageStandard, RegleEncadrant } from "@/types";

type Edition =
  | { type: "regle"; regle: RegleEncadrant | null }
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
    return { catalogue, pages };
  });
  const [recherche, setRecherche] = React.useState("");
  const [edition, setEdition] = React.useState<Edition | null>(null);

  if (isLoading) return <Chargement />;
  if (error || !data) return <p className="text-sm text-destructive">{error}</p>;

  const { catalogue, pages } = data;
  const terme = recherche.trim().toLowerCase();
  const correspond = (o: OptionCatalogue) =>
    !terme || `${o.libelle} ${o.description} ${o.consigne}`.toLowerCase().includes(terme);

  async function basculerMasquage(option: OptionCatalogue) {
    await masquerOption(encadrant.id, option.id, !option.masquee);
    await invalider();
    toast.success(option.masquee ? "Option restaurée." : "Option masquée.");
  }

  async function retirerOption(option: OptionEncadrant) {
    const ok = await confirmer({
      titre: "Supprimer cette option ?",
      description: `« ${option.libelle} » ne sera plus proposée. Les profils déjà enregistrés la gardent.`,
      action: "Supprimer",
      destructive: true,
    });
    if (!ok) return;
    await supprimerOption(option);
    await invalider();
    toast.success("Option supprimée.");
  }

  async function retirerRegle(regle: RegleCatalogue) {
    const n = regle.options.length;
    const ok = await confirmer({
      titre: "Supprimer cette règle ?",
      description: `« ${regle.libelle} »${n > 0 ? ` et ${n > 1 ? `ses ${n} options` : "son option"}` : ""} ne seront plus proposées. Les profils déjà enregistrés les gardent.`,
      action: "Supprimer",
      destructive: true,
    });
    if (!ok) return;
    await supprimerRegle(regle.creation!);
    await invalider();
    toast.success("Règle supprimée.");
  }

  const carte = (regle: RegleCatalogue) => {
    const visibles = regle.options.filter((o) => !o.masquee && correspond(o));
    const masquees = regle.options.filter((o) => o.masquee && correspond(o));
    if (terme && visibles.length + masquees.length === 0) return null;
    return (
      <Card key={regle.id} data-regle={regle.id}>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="min-w-60 flex-1">
            <CardTitle className="text-base">{regle.libelle}</CardTitle>
            {regle.description && <CardDescription>{regle.description}</CardDescription>}
          </div>
          <div className="flex items-center gap-1">
            {regle.creation && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Modifier la règle ${regle.libelle}`}
                  onClick={() => setEdition({ type: "regle", regle: regle.creation })}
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
              </>
            )}
            <Button
              variant="outline"
              size="sm"
              aria-label={`Ajouter une option à ${regle.libelle}`}
              onClick={() => setEdition({ type: "option", regle, option: null })}
            >
              <Plus className="size-4" />
              Ajouter une option
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {regle.options.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Aucune option : ajoutez-en une pour pouvoir utiliser cette règle dans un profil.
            </p>
          )}
          <ul className="divide-y">
            {visibles.map((o) => (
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
                onRetirer={() => (o.creation ? retirerOption(o.creation) : basculerMasquage(o))}
              />
            ))}
          </ul>
          {masquees.length > 0 && (
            <div className="rounded-md bg-muted/50 p-3">
              <p className="text-sm font-medium">Options masquées</p>
              <ul className="mt-1">
                {masquees.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-muted-foreground">{o.libelle}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Restaurer ${o.libelle}`}
                      onClick={() => basculerMasquage(o)}
                    >
                      <Eye className="size-4" />
                      Restaurer
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  const standard = catalogue.filter((r) => !r.creation);
  const creees = catalogue.filter((r) => r.creation);

  return (
    <div>
      <PageHeader
        title="Mes règles"
        description="Les règles standard, que vous pouvez adapter, et celles que vous créez. Vos changements servent aux prochains profils que vous enregistrez ; les profils existants ne changent pas tout seuls."
        actions={
          <Button onClick={() => setEdition({ type: "regle", regle: null })}>
            <Plus className="size-4" />
            Nouvelle règle
          </Button>
        }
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
      <section aria-labelledby="titre-standard" className="space-y-4">
        <h2 id="titre-standard" className="text-lg font-semibold">
          Règles standard
        </h2>
        {standard.map(carte)}
      </section>
      <section aria-labelledby="titre-creees" className="mt-8 space-y-4">
        <h2 id="titre-creees" className="text-lg font-semibold">
          Règles que j&apos;ai créées
        </h2>
        {creees.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucune pour l&apos;instant. Pour une exigence proche d&apos;une règle standard, ajoutez
            plutôt une option à cette règle.
          </p>
        ) : (
          creees.map(carte)
        )}
      </section>

      {edition?.type === "regle" && (
        <DialogueRegle
          encadrantId={encadrant.id}
          regle={edition.regle}
          onFermer={() => setEdition(null)}
          onEnregistre={invalider}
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
  onRetirer,
}: {
  option: OptionCatalogue;
  pages: PageStandard[];
  onModifier: () => void;
  onRetirer: () => void;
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
        <p className="text-sm">{option.description || option.consigne}</p>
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
          aria-label={`${option.creation ? "Supprimer" : "Masquer"} ${option.libelle}`}
          onClick={onRetirer}
        >
          {option.creation ? <Trash2 className="size-4" /> : <EyeOff className="size-4" />}
        </Button>
      </div>
    </li>
  );
}
