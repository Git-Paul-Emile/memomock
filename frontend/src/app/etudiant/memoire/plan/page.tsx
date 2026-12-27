"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ListOrdered, Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { ListeParties, nouvellePartie } from "@/components/regles/plan-corps";
import { Chargement } from "@/components/shared/chargement";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useEtudiant } from "@/context/auth-context";
import { useConfirmation } from "@/context/confirmation-context";
import { useAvertissementFermeture } from "@/hooks/use-avertissement-fermeture";
import { useInvalidation, useSuiviEtudiant, type SuiviEtudiant } from "@/hooks/use-donnees";
import {
  MemoireError,
  THEME_MAX,
  enregistrerMemoire,
  erreursMemoire,
  type SaisieMemoire,
} from "@/lib/memoire";
import { nombreDeParties } from "@/lib/regles/plan";
import type { PartiePlan, ProfilPedagogique } from "@/types";

function saisieInitiale({ memoire }: SuiviEtudiant, profil: ProfilPedagogique): SaisieMemoire {
  if (memoire && (memoire.parties.length > 0 || profil.plan?.type !== "libre"))
    return { theme: memoire.theme, parties: memoire.parties };
  const lignes = profil.plan?.type === "libre" ? profil.plan.min : 0;
  return {
    theme: memoire?.theme ?? "",
    parties: Array.from({ length: lignes }, nouvellePartie),
  };
}

function Formulaire({ suivi, profil }: { suivi: SuiviEtudiant; profil: ProfilPedagogique }) {
  const { etudiant, memoire, etats } = suivi;
  const router = useRouter();
  const invalider = useInvalidation();
  const confirmer = useConfirmation();
  const [saisie, setSaisie] = React.useState(() => saisieInitiale(suivi, profil));
  const [modifie, setModifie] = React.useState(false);
  const [erreurs, setErreurs] = React.useState<string[]>([]);
  const [envoi, setEnvoi] = React.useState(false);
  useAvertissementFermeture(modifie);
  const { plan } = profil;

  function modifier(changement: Partial<SaisieMemoire>) {
    setSaisie((s) => ({ ...s, ...changement }));
    setModifie(true);
  }

  async function autoriserRetrait(partie: PartiePlan): Promise<boolean> {
    if (!etats.some((e) => e.livrableId === partie.id && e.depotId)) return true;
    return confirmer({
      titre: `Retirer « ${partie.titre} » ?`,
      description:
        "Ce chapitre a déjà été déposé. À l'enregistrement du plan, il disparaîtra de votre Kanban. Vos fichiers et leurs analyses restent dans « Versions et analyses ».",
      action: "Retirer du plan",
      destructive: true,
    });
  }

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    const problemes = erreursMemoire(profil, saisie);
    setErreurs(problemes);
    if (problemes.length > 0) return;
    setEnvoi(true);
    try {
      await enregistrerMemoire(etudiant.id, profil, saisie);
      setModifie(false);
      await invalider();
      toast.success("Thème et plan enregistrés.");
      router.push("/etudiant/memoire");
    } catch (err) {
      setErreurs([
        err instanceof MemoireError ? err.message : "Enregistrement impossible. Réessayez.",
      ]);
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <form onSubmit={enregistrer} noValidate className="max-w-3xl space-y-6">
      {memoire && (
        <Button variant="ghost" size="sm" className="mb-2 -ml-2" asChild>
          <Link href="/etudiant/memoire">
            <ArrowLeft className="size-4" />
            Mon mémoire
          </Link>
        </Button>
      )}
      <PageHeader
        title={memoire ? "Thème et plan" : "Préparez votre mémoire"}
        description={
          memoire
            ? "Vous pouvez les modifier en cours de route."
            : "Avant votre premier dépôt, indiquez votre thème et vos chapitres. Vous pourrez les modifier ensuite."
        }
      />
      {erreurs.length > 0 && (
        <ul
          role="alert"
          className="list-inside list-disc rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {erreurs.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            <Label htmlFor="theme" className="text-base">
              Thème du mémoire
            </Label>
          </CardTitle>
          <CardDescription>Le sujet que vous traitez, en une phrase.</CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            id="theme"
            value={saisie.theme}
            maxLength={THEME_MAX}
            placeholder="L'impact du télétravail sur la motivation des employés"
            onChange={(e) => modifier({ theme: e.target.value })}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Chapitres</CardTitle>
          <CardDescription>
            {!plan
              ? "Votre encadreur n'a pas défini de plan : le corps du texte se dépose en un seul bloc."
              : plan.type === "impose"
                ? "Votre encadreur a fixé les chapitres pour toute la classe. Vous déposerez chacun séparément."
                : `${nombreDeParties(plan)}, entre l'introduction et la conclusion. Vous déposerez chaque chapitre séparément.`}
          </CardDescription>
        </CardHeader>
        {plan?.type === "impose" && (
          <CardContent>
            <ol className="list-inside list-decimal space-y-1 text-sm">
              {plan.parties.map((p) => (
                <li key={p.id}>{p.titre}</li>
              ))}
            </ol>
          </CardContent>
        )}
        {plan?.type === "libre" && (
          <CardContent>
            <ListeParties
              parties={saisie.parties}
              max={plan.max}
              autoriserRetrait={autoriserRetrait}
              onChange={(parties) => modifier({ parties })}
            />
          </CardContent>
        )}
      </Card>
      <Button type="submit" disabled={envoi}>
        {envoi ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
        Enregistrer
      </Button>
    </form>
  );
}

export default function PlanPage() {
  const etudiant = useEtudiant();
  const { data, isLoading, error } = useSuiviEtudiant(etudiant.id);

  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;
  if (!data.profilClasse) {
    return (
      <EmptyState
        icon={ListOrdered}
        title="Aucun profil pédagogique associé à votre classe"
        description="Vous pourrez indiquer votre thème et vos chapitres dès que votre encadreur aura associé un profil à la classe."
      />
    );
  }
  return <Formulaire suivi={data} profil={data.profilClasse} />;
}
