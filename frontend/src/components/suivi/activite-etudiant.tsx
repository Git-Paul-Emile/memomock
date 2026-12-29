"use client";

import * as React from "react";
import { Info } from "lucide-react";

import { Chargement } from "@/components/shared/chargement";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useApiResource } from "@/hooks/use-api-resource";
import type { SuiviEtudiant } from "@/hooks/use-donnees";
import { apiGet } from "@/lib/api";
import { avecChapitres, nomLivrable } from "@/lib/regles/profil";
import {
  JOURS_SANS_DEPOT,
  activite,
  bilanParLivrable,
  delaiMoyenReponse,
  evolutions,
  formatDuree,
  type Activite,
  type Changements,
  type EvolutionVersion,
} from "@/lib/travail";
import { formatDate, formatDateTime } from "@/lib/utils";
import { LIVRABLE_DOCUMENT, type ContenuDepot, type Depot } from "@/types";

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
const ilYA = (jours: number) => (jours === 0 ? "aujourd'hui" : `il y a ${pluriel(jours, "jour")}`);

function Fait({ libelle, children }: { libelle: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{libelle}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function resume({ motsAjoutes, motsSupprimes, paragraphes }: Changements): string {
  const nombre = (type: string) => paragraphes.filter((p) => p.type === type).length;
  const details = [
    [nombre("ajoute"), "ajouté"],
    [nombre("modifie"), "modifié"],
    [nombre("supprime"), "supprimé"],
  ] as const;
  return [
    `${pluriel(motsAjoutes, "mot")} ajouté${motsAjoutes > 1 ? "s" : ""}, ${motsSupprimes} supprimé${motsSupprimes > 1 ? "s" : ""}`,
    `paragraphes : ${details
      .filter(([n]) => n > 0)
      .map(([n, mot]) => `${n} ${mot}${n > 1 ? "s" : ""}`)
      .join(", ")}`,
  ].join(" · ");
}

const TITRES = { ajoute: "Ajouté", modifie: "Modifié", supprime: "Supprimé" } as const;
/** Nombre de paragraphes affichés : au-delà, lire le texte est plus utile. */
const PARAGRAPHES_MAX = 30;

function Passages({ changements }: { changements: Changements }) {
  const { paragraphes } = changements;
  const texte = (t: string) => t.replace(/^## /, "");
  return (
    <ul className="mt-3 space-y-3">
      {paragraphes.slice(0, PARAGRAPHES_MAX).map((p, i) => (
        <li key={i} className="border-l-2 pl-3 text-sm break-words">
          <p className="text-xs font-medium text-muted-foreground">{TITRES[p.type]}</p>
          {p.type === "modifie" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <p>
                <span className="block text-xs text-muted-foreground">Avant</span>
                {texte(p.avant!)}
              </p>
              <p>
                <span className="block text-xs text-muted-foreground">Après</span>
                {texte(p.apres!)}
              </p>
            </div>
          ) : (
            <p>{texte((p.apres ?? p.avant)!)}</p>
          )}
        </li>
      ))}
      {paragraphes.length > PARAGRAPHES_MAX && (
        <li className="text-sm text-muted-foreground">
          {`Les ${PARAGRAPHES_MAX} premiers paragraphes sur ${paragraphes.length} sont affichés.`}
        </li>
      )}
    </ul>
  );
}

function EvolutionDuDepot({
  evolution,
  nom,
}: {
  evolution: EvolutionVersion;
  nom: (livrableId: string) => string;
}) {
  if (!evolution.decoupee)
    return (
      <p className="text-sm text-muted-foreground">
        Comparaison impossible : l&apos;analyse de ce document n&apos;est pas terminée.
      </p>
    );
  const { livrables } = evolution;
  const changes = livrables.filter((l) => l.comparaison?.changements.paragraphes.length);
  const inchanges = livrables.filter((l) => l.comparaison?.changements.paragraphes.length === 0);
  const effaces = livrables.filter((l) => l.precedenteEffacee);
  const nouveaux = livrables.filter((l) => !l.comparaison && !l.precedenteEffacee);
  const lister = (liste: typeof livrables) =>
    liste.map((l) => `${nom(l.livrableId)} (${pluriel(l.mots, "mot")})`).join(", ");
  return (
    <div className="space-y-3 text-sm">
      {changes.map(({ livrableId, comparaison }) => (
        <details key={livrableId} className="rounded-md border p-3">
          <summary className="cursor-pointer">
            <span className="font-medium">{nom(livrableId)}</span>
            <span className="block text-muted-foreground">
              {`Depuis la version ${comparaison!.numero} : ${resume(comparaison!.changements)}`}
            </span>
          </summary>
          <Passages changements={comparaison!.changements} />
        </details>
      ))}
      {nouveaux.length > 0 && <p>{`Première version : ${lister(nouveaux)}.`}</p>}
      {inchanges.length > 0 && (
        <p className="text-muted-foreground">
          {`Sans changement : ${inchanges.map((l) => nom(l.livrableId)).join(", ")}.`}
        </p>
      )}
      {effaces.length > 0 && (
        <p className="text-muted-foreground">
          {`Version précédente non conservée : ${lister(effaces)}.`}
        </p>
      )}
      {livrables.length === 0 && (
        <p className="text-muted-foreground">Aucune partie attendue reconnue dans ce document.</p>
      )}
    </div>
  );
}

function Silence({ jours, enCours = false }: { jours: number; enCours?: boolean }) {
  if (jours < JOURS_SANS_DEPOT) return null;
  return (
    <li className="border-l-2 border-dashed py-2 pl-4 text-sm text-muted-foreground">
      {enCours ? `Aucun dépôt depuis ${jours} jours` : `${jours} jours sans dépôt`}
    </li>
  );
}

/**
 * Comment le mémoire a été construit : la même vue pour l'encadreur et pour l'étudiant. Des faits,
 * sans note ni pourcentage : ils ne prouvent pas qui a écrit le texte.
 */
export function ActiviteEtudiant({
  suivi,
  encadrant,
}: {
  suivi: SuiviEtudiant;
  encadrant: boolean;
}) {
  const { depots, analyses, memoire, profil } = suivi;
  const anciens = memoire?.anciensDepots;
  // Avec les chapitres tels qu'ils étaient au moment du dépôt.
  const profilDe = (depot: Depot | undefined) =>
    profil ? avecChapitres(profil, depot?.parties ?? []) : null;
  const faits = activite(depots, anciens);
  // Les textes sont lus seulement à l'ouverture de cette vue ; une version ne change jamais.
  const cle = depots.map((d) => `${d.id}:${d.analyseId}`);
  const textes = useApiResource(["evolutions", suivi.etudiant.id, cle], async () =>
    evolutions(
      await Promise.all(
        depots.map(async (depot) => ({
          depot,
          texte: (await apiGet<ContenuDepot>("contenus-depots", depot.id)).texte,
          analyse: analyses.find((a) => a.id === depot.analyseId) ?? null,
          livrableIds: [...(profilDe(depot)?.livrables ?? [])]
            .sort((a, b) => a.ordre - b.ordre)
            .map((l) => l.id),
        }))
      ),
      anciens
    )
  );

  return (
    <div className="space-y-6">
      <div className="flex gap-2 rounded-md border bg-muted/40 p-3 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <p>
          Ces chiffres décrivent les dépôts. Ils ne prouvent pas qui a rédigé le texte.{" "}
          {encadrant
            ? "Pour en juger, échangez avec l'étudiant. Il voit la même page que vous."
            : "Votre encadreur voit la même page que vous."}
        </p>
      </div>
      {!faits ? (
        <p className="text-sm text-muted-foreground">Aucun dépôt pour le moment.</p>
      ) : (
        <>
          <Bilan suivi={suivi} faits={faits} />
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Dépôts et changements</CardTitle>
              <CardDescription>
                {`Du plus récent au plus ancien. Chaque partie est comparée à sa version précédente. Un paragraphe déplacé sans être réécrit n'est pas compté.`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="space-y-4" aria-label="Dépôts">
                <Silence jours={faits.joursDepuisDernier} enCours />
                {[...faits.etapes].reverse().map(({ depot, ancien, joursAvant }) => {
                  const complet = depots.find((d) => d.numero === depot.numero);
                  const nom = (id: string) => nomLivrable(profilDe(complet), id);
                  const evolution = complet && textes.data?.get(complet.id);
                  return (
                    <React.Fragment key={depot.numero}>
                      <li className="space-y-2 border-l-2 border-primary pl-4">
                        <p className="text-sm">
                          <span className="font-medium">Version {depot.numero}</span>
                          {` · ${depot.type === "complet" ? "Document complet" : nom(depot.livrableId ?? "")}`}
                          <span className="block text-muted-foreground">
                            {formatDateTime(depot.createdAt)}
                          </span>
                        </p>
                        {ancien ? (
                          <p className="text-sm text-muted-foreground">
                            Texte non conservé : seule la date est gardée.
                          </p>
                        ) : textes.isLoading ? (
                          <Chargement />
                        ) : evolution ? (
                          <EvolutionDuDepot evolution={evolution} nom={nom} />
                        ) : (
                          <p className="text-sm text-destructive">
                            Le texte n&apos;a pas pu être chargé. Rechargez la page.
                          </p>
                        )}
                      </li>
                      <Silence jours={joursAvant ?? 0} />
                    </React.Fragment>
                  );
                })}
              </ol>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function Bilan({ suivi, faits }: { suivi: SuiviEtudiant; faits: Activite }) {
  const { depots, analyses, commentaires, memoire, profil } = suivi;
  const { etapes, joursDepuisDernier, plusLongSilence } = faits;
  const lignes = bilanParLivrable({
    livrableIds: [
      ...[...(profil?.livrables ?? [])].sort((a, b) => a.ordre - b.ordre).map((l) => l.id),
      LIVRABLE_DOCUMENT,
    ],
    depots,
    anciens: memoire?.anciensDepots,
    analyses,
    commentaires,
  });
  const delai = delaiMoyenReponse(commentaires);
  const nombre = (statut: string) => commentaires.filter((c) => c.statut === statut).length;
  const total = (cle: "signales" | "corriges") => lignes.reduce((s, l) => s + l.points[cle], 0);
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">En bref</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Fait libelle="Dépôts">
              {`${etapes.length}, depuis le ${formatDate(etapes[0].depot.createdAt)}`}
            </Fait>
            <Fait libelle="Dernier dépôt">{ilYA(joursDepuisDernier)}</Fait>
            <Fait libelle="Plus longue période sans dépôt">
              {plusLongSilence === 0 ? "Aucune" : pluriel(plusLongSilence, "jour")}
            </Fait>
            <Fait libelle="Points signalés par l'analyse">
              {total("signales") === 0
                ? "Aucun"
                : `${total("signales")}, dont ${total("corriges")} corrigé${total("corriges") > 1 ? "s" : ""}`}
            </Fait>
            <Fait libelle="Commentaires de l'encadreur">
              {commentaires.length === 0
                ? "Aucun"
                : `${commentaires.length}, dont ${nombre("ouvert")} à traiter, ${pluriel(nombre("repondu"), "répondu")} et ${nombre("clos")} clos`}
            </Fait>
            <Fait libelle="Délai moyen de réponse">
              {delai === null ? "Aucune réponse" : formatDuree(delai)}
            </Fait>
          </dl>
        </CardContent>
      </Card>
      {lignes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Par livrable</CardTitle>
            <CardDescription>
              D&apos;après les analyses conservées. Un point est corrigé quand la règle est
              respectée à sa dernière vérification.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Livrable</TableHead>
                  <TableHead>Versions</TableHead>
                  <TableHead>Dernier dépôt</TableHead>
                  <TableHead>Points corrigés</TableHead>
                  <TableHead>Commentaires traités</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lignes.map((l) => (
                  <TableRow key={l.livrableId}>
                    <TableCell className="font-medium">
                      {nomLivrable(profil, l.livrableId)}
                    </TableCell>
                    <TableCell>{l.versions}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {l.dernierDepot && formatDate(l.dernierDepot)}
                    </TableCell>
                    <TableCell>
                      {l.points.signales === 0
                        ? "Aucun signalé"
                        : `${l.points.corriges} sur ${l.points.signales}`}
                    </TableCell>
                    <TableCell>
                      {l.commentaires.total === 0
                        ? "Aucun reçu"
                        : `${l.commentaires.traites} sur ${l.commentaires.total}`}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  );
}
