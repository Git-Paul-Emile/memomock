"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";

import { InfoBulle } from "@/components/shared/info-bulle";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { optionParId } from "@/lib/regles/bibliotheque";
import { decrirePortee } from "@/lib/regles/catalogue";
import { consigneRegle } from "@/lib/regles/consignes";
import { nombreDeParties } from "@/lib/regles/plan";
import { libelleRegle, optionEnregistree } from "@/lib/regles/profil";
import { cn } from "@/lib/utils";
import type { LivrableProfil, OptionRegle, ProfilPedagogique } from "@/types";

const lieuEnClair = (option: OptionRegle, livrables: LivrableProfil[]) =>
  option.lieu === "toutes"
    ? "toutes"
    : decrirePortee(
        option,
        livrables.map((l) => ({ id: l.id, modele: l.modele, titre: l.nom }))
      );

const TEXTES = {
  etudiant: {
    titre: "Consignes du mémoire",
    obligatoire: "Obligatoire : compte dans votre avancement.",
    planLibre: "dont vous choisissez les titres selon votre thème",
  },
  encadrant: {
    titre: "Ce qui s'applique à la classe",
    obligatoire: "Obligatoire : compte dans l'avancement des étudiants.",
    planLibre: "dont chaque étudiant choisit les titres selon son thème",
  },
} as const;

/**
 * Ce qui est attendu de l'étudiant : les pages à rédiger et, pour chaque règle appliquée, les
 * exigences avec les valeurs choisies par l'encadreur. Pas de mode d'emploi : il figure dans les
 * recommandations de chaque analyse. L'encadreur voit le même contenu depuis la page de la classe.
 */
export function ConsignesProfil({
  profil,
  lecteur = "etudiant",
}: {
  profil: ProfilPedagogique;
  lecteur?: keyof typeof TEXTES;
}) {
  const textes = TEXTES[lecteur];
  const [ouvert, setOuvert] = React.useState(lecteur === "encadrant");
  const livrables = [...profil.livrables].sort((a, b) => a.ordre - b.ordre);
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle className="text-base">{textes.titre}</CardTitle>
          <CardDescription>
            {livrables.length} page{livrables.length > 1 ? "s" : ""} attendue
            {livrables.length > 1 ? "s" : ""} · {profil.regles.length} règle
            {profil.regles.length > 1 ? "s" : ""} appliquée{profil.regles.length > 1 ? "s" : ""}
          </CardDescription>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          aria-expanded={ouvert}
          aria-controls="consignes-detail"
          onClick={() => setOuvert((o) => !o)}
        >
          <ChevronDown className={cn("size-4 transition-transform", ouvert && "rotate-180")} />
          {ouvert ? "Masquer" : "Afficher"}
        </button>
      </CardHeader>
      {ouvert && (
        <CardContent id="consignes-detail" className="space-y-6 text-sm">
          <section>
            <h3 className="mb-2 font-semibold">Pages attendues</h3>
            <ul className="space-y-2">
              {livrables.map((l) => (
                <li key={l.id}>
                  <span className="flex items-center gap-1">
                    <span className="font-medium">{l.nom}</span>
                    {!l.obligatoire && <span className="text-muted-foreground">(facultative)</span>}
                    <InfoBulle sujet={l.nom}>
                      {l.obligatoire
                        ? textes.obligatoire
                        : "Facultative : suivie, mais pas exigée."}
                    </InfoBulle>
                  </span>
                  {l.description && <p className="text-muted-foreground">{l.description}</p>}
                </li>
              ))}
            </ul>
          </section>
          {profil.plan && (
            <section>
              <h3 className="mb-2 font-semibold">Plan du corps</h3>
              {profil.plan.type === "libre" ? (
                <p>{`${nombreDeParties(profil.plan)}, ${textes.planLibre}.`}</p>
              ) : (
                <>
                  <p className="mb-1">Les mêmes chapitres pour toute la classe, dans cet ordre :</p>
                  <ol className="list-inside list-decimal space-y-1">
                    {profil.plan.parties.map((p) => (
                      <li key={p.id}>{p.titre}</li>
                    ))}
                  </ol>
                </>
              )}
            </section>
          )}
          {profil.regles.map((r) => (
            <section key={r.regleId}>
              <h3 className="mb-2 font-semibold">{libelleRegle(r)}</h3>
              <ul className="list-inside list-disc space-y-1">
                {r.options.map((s) => {
                  const option = optionEnregistree(s, r.regleId);
                  if (!option) return null;
                  // Description réécrite par l'encadreur : elle complète l'exigence standard.
                  const standard = optionParId(s.optionId);
                  const precision =
                    standard && option.description !== standard.description
                      ? `${option.description} `
                      : null;
                  return (
                    <li key={s.optionId}>
                      {!standard && <span className="font-medium">{option.libelle} : </span>}
                      {precision}
                      {consigneRegle(option, s.parametres, profil.niveau)}
                      {option.lieu && ` Pages concernées : ${lieuEnClair(option, livrables)}.`}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </CardContent>
      )}
    </Card>
  );
}
