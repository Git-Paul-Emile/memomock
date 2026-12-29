"use client";

import * as React from "react";
import Link from "next/link";
import { FileDown, ListOrdered, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { ApercuGarde } from "@/components/document/apercu-garde";
import { ChoixModele } from "@/components/document/choix-modele";
import { EnTeteOfficiel } from "@/components/document/en-tete-officiel";
import { ReglagesDecor } from "@/components/document/reglages-decor";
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
import { useModifications } from "@/context/modifications-context";
import { useApiResource } from "@/hooks/use-api-resource";
import { useInvalidation, useSuiviEtudiant, type SuiviEtudiant } from "@/hooks/use-donnees";
import { apiGet } from "@/lib/api";
import { aUnePageDeGarde, contenuDocument } from "@/lib/document-depart/contenu";
import { DECOR_VIDE } from "@/lib/document-depart/decor";
import {
  CHAMP_MAX,
  GARDE_VIDE,
  MINISTERE,
  MODELES_GARDE,
  anneeAcademique,
  erreursGarde,
  textesGarde,
  type ErreursGarde,
} from "@/lib/document-depart/page-garde";
import { creerDocx, nomDeFichier } from "@/lib/document-depart/word";
import { erreursMemoire } from "@/lib/memoire";
import {
  chargerPageGarde,
  enregistrerPageGarde,
  memePageGarde,
  type SaisiePageGarde,
} from "@/lib/pages-de-garde";
import { libelleLivrable } from "@/lib/regles/profil";
import { telecharger } from "@/lib/stockage-fichiers";
import type { Encadrant, Memoire, ProfilPedagogique } from "@/types";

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
  depart,
}: {
  suivi: SuiviEtudiant;
  profil: ProfilPedagogique;
  memoire: Memoire;
  // Page de garde enregistrée, ou proposée la première fois.
  depart: SaisiePageGarde;
}) {
  const invalider = useInvalidation();
  const [garde, setGarde] = React.useState(depart);
  const [contenu, setContenu] = React.useState<string>(TOUT);
  const [erreurs, setErreurs] = React.useState<ErreursGarde>({});
  const [envoi, setEnvoi] = React.useState<"telecharger" | "enregistrer" | null>(null);
  const modifie = !memePageGarde(garde, depart);
  useModifications(modifie);
  const changer = (valeurs: Partial<SaisiePageGarde>) => setGarde((g) => ({ ...g, ...valeurs }));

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
    setEnvoi("telecharger");
    try {
      const blob = await creerDocx({ profil, plan, garde, decor: garde, identite });
      const livrable = livrables.find((l) => l.id === contenu);
      telecharger(blob, nomDeFichier(livrable ? libelleLivrable(livrable) : "Mon mémoire"));
      toast.success("Document créé. Remplacez les consignes entre crochets par votre texte.");
    } catch {
      toast.error("Le document n'a pas pu être créé. Réessayez.");
      setEnvoi(null);
      return;
    }
    // Le fichier est déjà téléchargé : un échec ici oblige seulement à ressaisir plus tard.
    if (plan.pageDeGarde) {
      await enregistrerPageGarde(suivi.etudiant.id, garde)
        .then(invalider)
        .catch(() => toast.error("Vos informations n'ont pas été gardées pour la prochaine fois."));
    }
    setEnvoi(null);
  }

  async function enregistrer() {
    setEnvoi("enregistrer");
    try {
      await enregistrerPageGarde(suivi.etudiant.id, garde);
      toast.success("Page de garde enregistrée.");
      await invalider();
    } catch {
      toast.error("La page de garde n'a pas été enregistrée. Réessayez.");
    }
    setEnvoi(null);
  }

  return (
    <form onSubmit={creer} noValidate className="space-y-6">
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
              Choisissez son apparence et ajoutez les logos de votre établissement. Votre nom, votre
              thème et votre filière sont déjà remplis.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
            <div className="min-w-0 space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                {CHAMPS.map(({ cle, libelle, exemple }) => {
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
                          changer({ [cle]: e.target.value });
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
                })}
              </div>
              <EnTeteOfficiel valeur={garde} onChange={changer} />
              <ReglagesDecor valeur={garde} onChange={changer} />
              <ChoixModele
                valeur={garde.modele}
                garde={garde}
                decor={garde}
                textes={textes}
                onChange={(m) => changer({ modele: m })}
              />
            </div>
            <section
              aria-label="Aperçu de la page de garde"
              className="space-y-2 lg:sticky lg:top-20"
            >
              <p className="text-sm font-medium">Aperçu</p>
              <ApercuGarde modele={modele} garde={garde} decor={garde} textes={textes} />
            </section>
          </CardContent>
        </Card>
      )}

      {modifie && (
        <p className="text-sm text-muted-foreground">Page de garde modifiée, non enregistrée.</p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={envoi !== null}>
          {envoi === "telecharger" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <FileDown className="size-4" />
          )}
          Télécharger le modèle
        </Button>
        {plan.pageDeGarde && (
          <Button
            type="button"
            variant="outline"
            disabled={envoi !== null || !modifie}
            onClick={enregistrer}
          >
            {envoi === "enregistrer" && <Loader2 className="size-4 animate-spin" />}
            Enregistrer la page de garde
          </Button>
        )}
      </div>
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

  const page = useApiResource(["page-garde", etudiant.id], () => chargerPageGarde(etudiant.id));

  if (isLoading || encadreur.isLoading || page.isLoading) return <Chargement />;
  if (error || !data || page.data === undefined)
    return (
      <p className="text-sm text-destructive">{error ?? page.error ?? "Chargement impossible."}</p>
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
      depart={
        page.data ?? {
          ...GARDE_VIDE,
          ...DECOR_VIDE,
          enTete: true,
          ministere: MINISTERE,
          drapeau: true,
          formateur: encadreur.data ?? "",
          annee: anneeAcademique(),
        }
      }
    />
  );
}
