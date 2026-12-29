"use client";

import * as React from "react";
import { FileDown, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ApercuGarde } from "@/components/document/apercu-garde";
import { ChoixModele } from "@/components/document/choix-modele";
import { EnTeteOfficiel } from "@/components/document/en-tete-officiel";
import { Chargement } from "@/components/shared/chargement";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEncadrant } from "@/context/auth-context";
import { useConfirmation } from "@/context/confirmation-context";
import { useApiResource } from "@/hooks/use-api-resource";
import { useInvalidation } from "@/hooks/use-donnees";
import { aUnePageDeGarde, contenuDocument, profilExemple } from "@/lib/document-depart/contenu";
import { COULEURS, DECOR_VIDE, LIBELLES_CADRE } from "@/lib/document-depart/decor";
import { LogoError, lireLogo } from "@/lib/document-depart/logo";
import {
  CHAMP_MAX,
  MODELES_GARDE,
  anneeAcademique,
  textesGarde,
} from "@/lib/document-depart/page-garde";
import { creerDocx } from "@/lib/document-depart/word";
import {
  chargerPageGarde,
  enregistrerPageGardeClasse,
  supprimerPageGarde,
  type SaisiePageGarde,
} from "@/lib/pages-de-garde";
import { telecharger } from "@/lib/stockage-fichiers";
import type { CadrePage, Classe, ImageGarde, PageGardeClasse, ProfilPedagogique } from "@/types";

const VIDE: SaisiePageGarde = {
  modele: "classique",
  etablissement: "",
  departement: "",
  enTete: true,
  ...DECOR_VIDE,
  drapeau: true,
};

function ChampLogo({
  id,
  libelle,
  image,
  onChange,
}: {
  id: string;
  libelle: string;
  image: ImageGarde | null;
  onChange: (image: ImageGarde | null) => void;
}) {
  const champ = React.useRef<HTMLInputElement>(null);
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [lecture, setLecture] = React.useState(false);

  async function lire(fichier: File | undefined) {
    if (!fichier) return;
    setErreur(null);
    setLecture(true);
    try {
      onChange(await lireLogo(fichier));
    } catch (err) {
      setErreur(err instanceof LogoError ? err.message : "Cette image n'a pas pu être lue.");
    }
    setLecture(false);
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{libelle}</Label>
      <div className="flex items-center gap-2">
        {image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image.donnees}
            alt=""
            className="size-12 shrink-0 rounded-md border bg-white object-contain p-1"
          />
        )}
        <input
          ref={champ}
          id={id}
          type="file"
          accept="image/png,image/jpeg"
          className="sr-only"
          tabIndex={-1}
          aria-describedby={erreur ? `${id}-erreur` : undefined}
          onChange={(e) => {
            void lire(e.target.files?.[0]);
            // Le même fichier peut être choisi de nouveau.
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={lecture}
          onClick={() => champ.current?.click()}
        >
          {lecture ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
          {image ? "Remplacer" : "Choisir une image"}
        </Button>
        {image && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Retirer : ${libelle}`}
            onClick={() => onChange(null)}
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </div>
      {erreur && (
        <p id={`${id}-erreur`} role="alert" className="text-sm text-destructive">
          {erreur}
        </p>
      )}
    </div>
  );
}

function Formulaire({
  classe,
  profil,
  enregistree,
}: {
  classe: Classe;
  profil: ProfilPedagogique | undefined;
  enregistree: PageGardeClasse | null;
}) {
  const encadrant = useEncadrant();
  const confirmer = useConfirmation();
  const invalider = useInvalidation();
  const [saisie, setSaisie] = React.useState<SaisiePageGarde>(enregistree ?? VIDE);
  const [erreur, setErreur] = React.useState(false);
  const [envoi, setEnvoi] = React.useState<"enregistrer" | "exemple" | null>(null);
  const changer = (valeurs: Partial<SaisiePageGarde>) => setSaisie((s) => ({ ...s, ...valeurs }));

  const garde = {
    ...saisie,
    formateur: `${encadrant.prenom} ${encadrant.nom}`,
    annee: anneeAcademique(),
  };
  const identite = {
    auteur: "Prénom et nom de l'étudiant",
    theme: "Thème choisi par l'étudiant",
    niveau: profil?.niveau ?? "master",
    filiere: profil?.filiere ?? "Filière",
  };
  const textes = textesGarde(garde, identite);
  const modele = MODELES_GARDE.find((m) => m.id === saisie.modele) ?? MODELES_GARDE[0];

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    if (!saisie.etablissement.trim()) {
      setErreur(true);
      document.getElementById("classe-etablissement")?.focus();
      return;
    }
    setEnvoi("enregistrer");
    try {
      await enregistrerPageGardeClasse(classe.id, saisie);
      toast.success("Page de garde enregistrée : toute la classe l'utilise.");
      await invalider();
    } catch {
      toast.error("La page de garde n'a pas été enregistrée. Réessayez.");
    }
    setEnvoi(null);
  }

  async function exemple(profilClasse: ProfilPedagogique) {
    setEnvoi("exemple");
    try {
      const complet = profilExemple(profilClasse);
      const plan = contenuDocument(complet);
      telecharger(
        await creerDocx({ profil: complet, plan, garde, decor: saisie, identite }),
        "exemple-document-de-depart.docx"
      );
    } catch {
      toast.error("Le document n'a pas pu être créé. Réessayez.");
    }
    setEnvoi(null);
  }

  async function retirer() {
    const ok = await confirmer({
      titre: "Laisser les étudiants choisir ?",
      description:
        "Vos réglages et vos logos seront supprimés. Chaque étudiant choisira son modèle et remplira son établissement.",
      action: "Supprimer mes réglages",
      destructive: true,
    });
    if (!ok) return;
    try {
      await supprimerPageGarde(classe.id);
      setSaisie(VIDE);
      toast.success("Les étudiants choisissent de nouveau leur page de garde.");
      await invalider();
    } catch {
      toast.error("La suppression a échoué. Réessayez.");
    }
  }

  return (
    <form
      onSubmit={enregistrer}
      noValidate
      className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]"
    >
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Page de garde de la classe</CardTitle>
          <CardDescription>
            {enregistree
              ? "Vos étudiants la reçoivent dans leur document de départ. Vous pouvez la modifier à tout moment."
              : "Facultatif. Tant que vous n'enregistrez rien, chaque étudiant choisit son modèle."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {profil && !aUnePageDeGarde(profil) && (
            <p className="rounded-md border bg-muted/40 p-3 text-sm">
              Le profil de cette classe ne demande pas de page de garde : elle ne sera pas ajoutée
              au document des étudiants.
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="classe-etablissement">Établissement</Label>
              <Input
                id="classe-etablissement"
                value={saisie.etablissement}
                maxLength={CHAMP_MAX}
                placeholder="Université Cheikh Anta Diop de Dakar"
                aria-invalid={erreur}
                aria-describedby={erreur ? "erreur-classe-etablissement" : undefined}
                onChange={(e) => {
                  changer({ etablissement: e.target.value });
                  setErreur(false);
                }}
              />
              {erreur && (
                <p id="erreur-classe-etablissement" className="text-sm text-destructive">
                  Indiquez l&apos;établissement.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="classe-departement">Faculté ou département (facultatif)</Label>
              <Input
                id="classe-departement"
                value={saisie.departement}
                maxLength={CHAMP_MAX}
                placeholder="Faculté des Sciences et Techniques"
                onChange={(e) => changer({ departement: e.target.value })}
              />
            </div>
          </div>
          <EnTeteOfficiel valeur={saisie} onChange={changer} />
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <ChampLogo
                id="logo-gauche"
                libelle="Logo de l'établissement"
                image={saisie.logoGauche}
                onChange={(logoGauche) => changer({ logoGauche })}
              />
              <ChampLogo
                id="logo-droite"
                libelle="Second logo (facultatif)"
                image={saisie.logoDroite}
                onChange={(logoDroite) => changer({ logoDroite })}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              PNG ou JPG, 5 Mo au plus. L&apos;image est réduite automatiquement.
            </p>
            <div className="flex items-center gap-2">
              <Checkbox
                id="garde-drapeau"
                checked={saisie.drapeau}
                onCheckedChange={(coche) => changer({ drapeau: coche === true })}
              />
              <Label htmlFor="garde-drapeau">Ajouter le drapeau du Sénégal</Label>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Cadre autour de la page</legend>
              <div className="flex flex-wrap gap-4 text-sm">
                {(Object.keys(LIBELLES_CADRE) as CadrePage[]).map((c) => (
                  <label key={c} className="flex cursor-pointer items-center gap-2">
                    <input
                      type="radio"
                      name="cadre"
                      value={c}
                      checked={saisie.cadre === c}
                      onChange={() => changer({ cadre: c })}
                      className="accent-[var(--primary)]"
                    />
                    {LIBELLES_CADRE[c]}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Couleur du cadre et des filets</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                {COULEURS.map(({ valeur, nom }) => (
                  <label key={valeur} className="flex cursor-pointer items-center gap-2">
                    <input
                      type="radio"
                      name="couleur"
                      value={valeur}
                      checked={saisie.couleur === valeur}
                      onChange={() => changer({ couleur: valeur })}
                      style={{ accentColor: `#${valeur}` }}
                    />
                    <span
                      aria-hidden="true"
                      className="size-3 rounded-sm"
                      style={{ background: `#${valeur}` }}
                    />
                    {nom}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <ChoixModele
            valeur={saisie.modele}
            garde={saisie}
            decor={saisie}
            textes={textes}
            onChange={(m) => changer({ modele: m })}
          />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={envoi !== null}>
              {envoi === "enregistrer" && <Loader2 className="size-4 animate-spin" />}
              Enregistrer la page de garde
            </Button>
            {profil && (
              <Button
                type="button"
                variant="outline"
                disabled={envoi !== null}
                onClick={() => exemple(profil)}
              >
                {envoi === "exemple" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <FileDown className="size-4" />
                )}
                Télécharger un exemple
              </Button>
            )}
            {enregistree && (
              <Button type="button" variant="ghost" disabled={envoi !== null} onClick={retirer}>
                Laisser les étudiants choisir
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
      <section aria-label="Aperçu de la page de garde" className="space-y-2 lg:sticky lg:top-20">
        <p className="text-sm font-medium">Aperçu</p>
        <ApercuGarde modele={modele} garde={saisie} decor={saisie} textes={textes} />
      </section>
    </form>
  );
}

/** Page de garde commune à la classe : modifiable à tout moment, même après des dépôts. */
export function PageGardeDeLaClasse({
  classe,
  profil,
}: {
  classe: Classe;
  profil: ProfilPedagogique | undefined;
}) {
  const { data, isLoading, error } = useApiResource(["page-garde", classe.id], () =>
    chargerPageGarde(classe.id)
  );
  if (isLoading) return <Chargement />;
  if (error || data === undefined)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;
  return <Formulaire classe={classe} profil={profil} enregistree={data} />;
}
