"use client";

import * as React from "react";
import Link from "next/link";
import { FileDown, ListOrdered, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { ApercuGarde } from "@/components/document/apercu-garde";
import { Chargement } from "@/components/shared/chargement";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
  MINISTERE,
  MODELES_GARDE,
  anneeAcademique,
  erreursGarde,
  lignesGarde,
  textesGarde,
  type ErreursGarde,
} from "@/lib/document-depart/page-garde";
import { creerDocx, nomDeFichier } from "@/lib/document-depart/word";
import { enregistrerPageGarde, erreursMemoire } from "@/lib/memoire";
import { libelleLivrable } from "@/lib/regles/profil";
import { telecharger } from "@/lib/stockage-fichiers";
import { cn } from "@/lib/utils";
import type { Encadrant, Memoire, PageGarde, ProfilPedagogique } from "@/types";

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
}: {
  suivi: SuiviEtudiant;
  profil: ProfilPedagogique;
  memoire: Memoire;
  formateur: string;
}) {
  const invalider = useInvalidation();
  const [garde, setGarde] = React.useState<PageGarde>(
    () => memoire.pageGarde ?? { ...GARDE_VIDE, formateur, annee: anneeAcademique() }
  );
  const [contenu, setContenu] = React.useState<string>(TOUT);
  const [erreurs, setErreurs] = React.useState<ErreursGarde>({});
  const [envoi, setEnvoi] = React.useState(false);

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
      const blob = await creerDocx({ profil, plan, garde, identite });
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
      await enregistrerPageGarde(suivi.etudiant.id, garde)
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
              Votre nom, votre thème et votre filière sont déjà remplis.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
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
                        setGarde({ ...garde, [cle]: e.target.value });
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
            <div className="space-y-4">
              <div className="flex items-start gap-2">
                <Checkbox
                  id="garde-en-tete"
                  checked={garde.enTete ?? false}
                  aria-describedby="aide-en-tete"
                  onCheckedChange={(coche) =>
                    setGarde({
                      ...garde,
                      enTete: coche === true,
                      ministere: garde.ministere ?? MINISTERE,
                    })
                  }
                />
                <div className="space-y-1">
                  <Label htmlFor="garde-en-tete">Ajouter l&apos;en-tête officiel</Label>
                  <p id="aide-en-tete" className="text-sm text-muted-foreground">
                    République du Sénégal, devise et ministère. Suivez l&apos;usage de votre
                    établissement.
                  </p>
                </div>
              </div>
              {garde.enTete && (
                <div className="space-y-2">
                  <Label htmlFor="garde-ministere">Ministère (facultatif)</Label>
                  <Input
                    id="garde-ministere"
                    value={garde.ministere ?? ""}
                    maxLength={CHAMP_MAX}
                    onChange={(e) => setGarde({ ...garde, ministere: e.target.value })}
                  />
                </div>
              )}
            </div>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Modèle</legend>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {MODELES_GARDE.map((m) => (
                  <label
                    key={m.id}
                    className={cn(
                      "cursor-pointer space-y-2 rounded-md border p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                      garde.modele === m.id && "border-primary bg-accent"
                    )}
                  >
                    <span className="flex items-start gap-2">
                      <input
                        type="radio"
                        name="modele"
                        value={m.id}
                        checked={garde.modele === m.id}
                        onChange={() => setGarde({ ...garde, modele: m.id })}
                        className="mt-1 accent-[var(--primary)]"
                      />
                      <span>
                        <span className="block text-sm font-medium">{m.nom}</span>
                        <span className="block text-xs text-muted-foreground">{m.description}</span>
                      </span>
                    </span>
                    <span aria-hidden="true" className="block">
                      <ApercuGarde lignes={lignesGarde(m, garde)} textes={textes} />
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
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

  if (isLoading || encadreur.isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;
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
    <Formulaire suivi={data} profil={profil} memoire={memoire} formateur={encadreur.data ?? ""} />
  );
}
