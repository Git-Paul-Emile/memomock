"use client";

import * as React from "react";
import Link from "next/link";
import { FileDown, ListOrdered, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { ApercuGarde } from "@/components/document/apercu-garde";
import { ChoixModele } from "@/components/document/choix-modele";
import { EnTeteOfficiel } from "@/components/document/en-tete-officiel";
import { Chargement } from "@/components/shared/chargement";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEtudiant } from "@/context/auth-context";
import { useApiResource } from "@/hooks/use-api-resource";
import { useInvalidation, useSuiviEtudiant, type SuiviEtudiant } from "@/hooks/use-donnees";
import { apiGet } from "@/lib/api";
import { aUnePageDeGarde, contenuDocument } from "@/lib/document-depart/contenu";
import {
  CHAMP_MAX,
  GARDE_VIDE,
  MODELES_GARDE,
  anneeAcademique,
  erreursGarde,
  textesGarde,
  type ErreursGarde,
} from "@/lib/document-depart/page-garde";
import { creerDocx, nomDeFichier } from "@/lib/document-depart/word";
import { enregistrerPageGarde, erreursMemoire } from "@/lib/memoire";
import { chargerPageGarde, pageGardeEffective } from "@/lib/pages-de-garde";
import { libelleLivrable } from "@/lib/regles/profil";
import { telecharger } from "@/lib/stockage-fichiers";
import type { Encadrant, Memoire, PageGarde, PageGardeClasse, ProfilPedagogique } from "@/types";

const TOUT = "tout";

const CHAMPS = [
  {
    cle: "etablissement",
    libelle: "Établissement",
    exemple: "Université Cheikh Anta Diop de Dakar",
  },
  {
    cle: "departement",
    libelle: "Faculté ou département (facultatif)",
    exemple: "Faculté des Sciences et Techniques",
  },
  { cle: "formateur", libelle: "Formateur ou encadreur", exemple: "" },
  { cle: "annee", libelle: "Année académique", exemple: "2026-2027" },
] as const;

function Formulaire({
  suivi,
  profil,
  memoire,
  formateur,
  classe,
}: {
  suivi: SuiviEtudiant;
  profil: ProfilPedagogique;
  memoire: Memoire;
  formateur: string;
  // Page de garde fixée par l'encadreur ; null si l'étudiant choisit.
  classe: PageGardeClasse | null;
}) {
  const invalider = useInvalidation();
  const [saisie, setSaisie] = React.useState<PageGarde>(
    () => memoire.pageGarde ?? { ...GARDE_VIDE, formateur, annee: anneeAcademique() }
  );
  const [contenu, setContenu] = React.useState<string>(TOUT);
  const [erreurs, setErreurs] = React.useState<ErreursGarde>({});
  const [envoi, setEnvoi] = React.useState(false);

  const garde = pageGardeEffective(saisie, classe);
  const modele = MODELES_GARDE.find((m) => m.id === garde.modele) ?? MODELES_GARDE[0];

  const livrables = [...profil.livrables].sort((a, b) => a.ordre - b.ordre);
  const plan = contenuDocument(profil, contenu === TOUT ? null : contenu);
  const identite = {
    auteur: `${suivi.etudiant.prenom} ${suivi.etudiant.nom}`,
    theme: memoire.theme,
    niveau: profil.niveau,
    filiere: profil.filiere,
  };
  const textes = textesGarde(garde, identite);

  async function creer(e: React.FormEvent) {
    e.preventDefault();
    const manques = plan.pageDeGarde ? erreursGarde(garde) : {};
    setErreurs(manques);
    const [premier] = Object.keys(manques);
    if (premier) {
      document.getElementById(`garde-${premier}`)?.focus();
      return;
    }
    setEnvoi(true);
    try {
      const blob = await creerDocx({ profil, plan, garde, decor: classe ?? undefined, identite });
      const livrable = livrables.find((l) => l.id === contenu);
      telecharger(blob, nomDeFichier(livrable ? libelleLivrable(livrable) : "Mon mémoire"));
      toast.success("Document créé. Remplacez les consignes entre crochets par votre texte.");
    } catch {
      toast.error("Le document n'a pas pu être créé. Réessayez.");
      setEnvoi(false);
      return;
    }
    // Le fichier est déjà téléchargé : un échec ici oblige seulement à ressaisir plus tard.
    if (plan.pageDeGarde) {
      await enregistrerPageGarde(suivi.etudiant.id, saisie)
        .then(invalider)
        .catch(() => toast.error("Vos informations n'ont pas été gardées pour la prochaine fois."));
    }
    setEnvoi(false);
  }

  return (
    <form onSubmit={creer} noValidate className="max-w-4xl space-y-6">
      <PageHeader
        title="Document de départ"
        description="Un fichier Word déjà réglé selon les consignes de votre encadreur : marges, police, titres, pages et chapitres. Vous écrivez votre texte à la place des consignes."
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Contenu du fichier</CardTitle>
          <CardDescription>
            Tout le mémoire dans un seul fichier, ou une seule partie à déposer séparément.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Select value={contenu} onValueChange={setContenu}>
            <SelectTrigger className="w-full sm:w-96" aria-label="Contenu du fichier">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TOUT}>Tout le mémoire</SelectItem>
              {livrables.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {libelleLivrable(l)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {plan.pageDeGarde && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Page de garde</CardTitle>
            <CardDescription>
              {classe
                ? "Votre encadreur a préparé cette page pour la classe. Vérifiez son nom et l'année."
                : "Votre nom, votre thème et votre filière sont déjà remplis."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              {CHAMPS.filter(({ cle }) => !classe || cle === "formateur" || cle === "annee").map(
                ({ cle, libelle, exemple }) => {
                  const erreur = cle === "departement" ? undefined : erreurs[cle];
                  return (
                    <div key={cle} className="space-y-2">
                      <Label htmlFor={`garde-${cle}`}>{libelle}</Label>
                      <Input
                        id={`garde-${cle}`}
                        value={garde[cle]}
                        maxLength={CHAMP_MAX}
                        placeholder={exemple}
                        aria-invalid={Boolean(erreur)}
                        aria-describedby={erreur ? `erreur-${cle}` : undefined}
                        onChange={(e) => {
                          setSaisie({ ...saisie, [cle]: e.target.value });
                          setErreurs({ ...erreurs, [cle]: undefined });
                        }}
                      />
                      {erreur && (
                        <p id={`erreur-${cle}`} className="text-sm text-destructive">
                          {erreur}
                        </p>
                      )}
                    </div>
                  );
                }
              )}
            </div>
            {classe ? (
              <div className="max-w-sm">
                <ApercuGarde modele={modele} garde={garde} decor={classe} textes={textes} />
              </div>
            ) : (
              <>
                <EnTeteOfficiel valeur={garde} onChange={(v) => setSaisie({ ...saisie, ...v })} />
                <ChoixModele
                  valeur={garde.modele}
                  garde={garde}
                  textes={textes}
                  onChange={(m) => setSaisie({ ...saisie, modele: m })}
                />
              </>
            )}
          </CardContent>
        </Card>
      )}

      <Button type="submit" disabled={envoi}>
        {envoi ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
        Télécharger le document Word
      </Button>
      {!aUnePageDeGarde(profil) && (
        <p className="text-sm text-muted-foreground">
          Votre encadreur ne demande pas de page de garde.
        </p>
      )}
    </form>
  );
}

export default function DocumentDepartPage() {
  const etudiant = useEtudiant();
  const { data, isLoading, error } = useSuiviEtudiant(etudiant.id);
  // Son nom est proposé pour la page de garde ; sans lui, l'étudiant le saisit.
  const encadreur = useApiResource(["nom-encadreur", etudiant.encadrantId], () =>
    apiGet<Encadrant>("users", etudiant.encadrantId)
      .then(({ prenom, nom }) => `${prenom} ${nom}`)
      .catch(() => "")
  );

  const classe = useApiResource(["page-garde", etudiant.classeId], () =>
    chargerPageGarde(etudiant.classeId)
  );

  if (isLoading || encadreur.isLoading || classe.isLoading) return <Chargement />;
  if (error || !data || classe.data === undefined)
    return (
      <p className="text-sm text-destructive">
        {error ?? classe.error ?? "Chargement impossible."}
      </p>
    );
  const { profil, profilClasse, memoire } = data;
  if (!profil || !profilClasse) {
    return (
      <EmptyState
        icon={FileDown}
        title="Aucun profil pédagogique associé à votre classe"
        description="Votre document de départ sera disponible dès que votre encadreur aura associé un profil à la classe."
      />
    );
  }
  const manques = erreursMemoire(profilClasse, memoire);
  if (!memoire || manques.length > 0) {
    return (
      <EmptyState
        icon={ListOrdered}
        title="Complétez d'abord votre thème et votre plan"
        description="Le document contient vos chapitres et votre thème."
        action={
          <Button asChild>
            <Link href="/etudiant/memoire/plan">Compléter</Link>
          </Button>
        }
      />
    );
  }
  return (
    <Formulaire
      suivi={data}
      profil={profil}
      memoire={memoire}
      formateur={encadreur.data ?? ""}
      classe={classe.data}
    />
  );
}
