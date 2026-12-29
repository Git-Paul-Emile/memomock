"use client";

import * as React from "react";
import Link from "next/link";
import { Download, GitCompare, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DepotError, MAX_VERSIONS, peutEtreRelance, relancerAnalyse } from "@/lib/depots";
import { useAvertissementFermeture } from "@/hooks/use-avertissement-fermeture";
import { avecChapitres, nomLivrable } from "@/lib/regles/profil";
import { lireFichier, telecharger } from "@/lib/stockage-fichiers";
import { formatDateTime, formatFileSize } from "@/lib/utils";
import type { Analyse, Depot, EtatLivrable, ProfilPedagogique } from "@/types";

import { ComparaisonAnalyses } from "./comparaison-analyses";

const LIBELLES_ANALYSE = {
  en_cours: "En cours",
  terminee: "Terminée",
  echec: "Échec",
  interrompue: "Interrompue",
} as const;
const VARIANTES_ANALYSE = {
  en_cours: "secondary",
  terminee: "success",
  echec: "destructive",
  interrompue: "warning",
} as const;

/**
 * Historique des versions déposées : chaque version garde son analyse ; les anciennes peuvent
 * être téléchargées (depuis ce navigateur) et comparées à la suivante.
 */
export function HistoriqueVersions({
  depots,
  analyses,
  etats,
  profil,
  lienAnalyse,
  lienTexte,
  peutRelancer,
  onChange,
}: {
  depots: Depot[];
  analyses: Analyse[];
  etats: EtatLivrable[];
  profil: ProfilPedagogique | null;
  lienAnalyse: (analyseId: string) => string;
  lienTexte: (depotId: string) => string;
  peutRelancer: boolean;
  onChange: () => void;
}) {
  const [comparaison, setComparaison] = React.useState<{ avant: Analyse; apres: Analyse } | null>(
    null
  );
  const [relance, setRelance] = React.useState<string | null>(null);
  useAvertissementFermeture(relance !== null);
  const analysesParId = new Map(analyses.map((a) => [a.id, a]));
  const tries = [...depots].sort((a, b) => b.numero - a.numero);

  async function telechargerVersion(depot: Depot) {
    const blob = await lireFichier(depot.id);
    if (!blob) {
      toast.error(
        "Fichier indisponible : il n'est conservé que dans le navigateur où il a été déposé."
      );
      return;
    }
    telecharger(blob, depot.nomFichier);
  }

  async function relancer(depot: Depot) {
    setRelance(depot.id);
    try {
      const resultat = await relancerAnalyse(depot.id);
      if (resultat.statutAnalyse === "terminee")
        toast.success("Analyse terminée, Kanban mis à jour.");
      else toast.error("L'analyse a de nouveau échoué.");
    } catch (err) {
      toast.error(err instanceof DepotError ? err.message : "Impossible de relancer l'analyse.");
    } finally {
      setRelance(null);
      onChange();
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {`Les ${MAX_VERSIONS} dernières versions sont conservées, ainsi que celles qui déterminent encore l'état d'un livrable.`}
      </p>
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Version</TableHead>
              <TableHead>Dépôt</TableHead>
              <TableHead>Fichier</TableHead>
              <TableHead>Analyse</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tries.map((depot, i) => {
              const analyse = depot.analyseId ? analysesParId.get(depot.analyseId) : undefined;
              const precedent = tries[i + 1];
              const analysePrecedente = precedent?.analyseId
                ? analysesParId.get(precedent.analyseId)
                : undefined;
              const erreurs =
                analyse?.resultats.filter((r) => r.statut === "non_respectee").length ?? 0;
              return (
                <TableRow key={depot.id}>
                  <TableCell className="font-medium">
                    v{depot.numero}
                    {i === 0 && (
                      <Badge variant="secondary" className="ml-2">
                        Courante
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <div>
                      {depot.type === "complet"
                        ? "Document complet"
                        : `Partiel : ${nomLivrable(profil && avecChapitres(profil, depot.parties ?? []), depot.livrableId ?? "")}`}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatDateTime(depot.createdAt)}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="max-w-56 truncate" title={depot.nomFichier}>
                      {depot.nomFichier}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {depot.format.toUpperCase()} · {formatFileSize(depot.tailleOctets)}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={VARIANTES_ANALYSE[depot.statutAnalyse]}>
                      {LIBELLES_ANALYSE[depot.statutAnalyse]}
                    </Badge>
                    {analyse?.resultats.some((r) => r.enAttenteIa) && (
                      <div className="mt-1 text-xs text-muted-foreground">
                        Vérification incomplète
                      </div>
                    )}
                    {analyse && (
                      <div className="mt-1 text-xs text-muted-foreground">
                        {erreurs} point{erreurs > 1 ? "s" : ""} à corriger ·{" "}
                        {analyse.source === "gemini" ? "IA Gemini" : "contrôles locaux"}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap justify-end gap-2">
                      {analyse && (
                        <Button size="sm" variant="outline" asChild>
                          <Link href={lienAnalyse(analyse.id)}>Voir l&apos;analyse</Link>
                        </Button>
                      )}
                      <Button size="sm" variant="outline" asChild>
                        <Link
                          href={lienTexte(depot.id)}
                          aria-label={`Lire le texte de la version ${depot.numero}`}
                        >
                          Lire le texte
                        </Link>
                      </Button>
                      {analyse && analysePrecedente && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setComparaison({ avant: analysePrecedente, apres: analyse })
                          }
                          aria-label={`Comparer v${depot.numero} à v${precedent.numero}`}
                        >
                          <GitCompare className="size-4" />
                          Comparer
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => telechargerVersion(depot)}
                        aria-label={`Télécharger v${depot.numero}`}
                      >
                        <Download className="size-4" />
                      </Button>
                      {peutRelancer && peutEtreRelance(depot, etats) && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => relancer(depot)}
                          disabled={relance !== null}
                        >
                          <RefreshCw className="size-4" />
                          Réanalyser
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {comparaison && profil && (
        <ComparaisonAnalyses
          avant={comparaison.avant}
          apres={comparaison.apres}
          profil={profil}
          numeros={[
            depots.find((d) => d.id === comparaison.avant.depotId)?.numero ?? 0,
            depots.find((d) => d.id === comparaison.apres.depotId)?.numero ?? 0,
          ]}
          onFermer={() => setComparaison(null)}
        />
      )}
    </div>
  );
}
