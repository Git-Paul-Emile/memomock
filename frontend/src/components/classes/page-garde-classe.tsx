"use client";

import * as React from "react";
import { Copy, FileDown, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ChoixCouleur } from "@/components/classes/choix-couleur";
import { ApercuGarde } from "@/components/document/apercu-garde";
import { ChoixModele } from "@/components/document/choix-modele";
import { EnTeteOfficiel } from "@/components/document/en-tete-officiel";
import { Chargement } from "@/components/shared/chargement";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEncadrant } from "@/context/auth-context";
import { useConfirmation } from "@/context/confirmation-context";
import { useModifications } from "@/context/modifications-context";
import { useApiResource } from "@/hooks/use-api-resource";
import { useInvalidation } from "@/hooks/use-donnees";
import { aUnePageDeGarde, contenuDocument, profilExemple } from "@/lib/document-depart/contenu";
import { DECOR_VIDE, LIBELLES_CADRE } from "@/lib/document-depart/decor";
import { LogoError, lireLogo } from "@/lib/document-depart/logo";
import {
  CHAMP_MAX,
  MODELES_GARDE,
  anneeAcademique,
  textesGarde,
} from "@/lib/document-depart/page-garde";
import { creerDocx } from "@/lib/document-depart/word";
import {
  chargerReglages,
  enregistrerPageGardeClasse,
  laisserChoisir,
  memeReglage,
  reprendreReglage,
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
  autres,
}: {
  classe: Classe;
  profil: ProfilPedagogique | undefined;
  enregistree: PageGardeClasse | null;
  // Réglages des autres classes de l'encadreur.
  autres: { nom: string; reglage: PageGardeClasse }[];
}) {
  const encadrant = useEncadrant();
  const invalider = useInvalidation();
  const confirmer = useConfirmation();
  const [saisie, setSaisie] = React.useState<SaisiePageGarde>(() =>
    enregistree ? reprendreReglage(enregistree) : VIDE
  );
  const [erreur, setErreur] = React.useState(false);
  const [envoi, setEnvoi] = React.useState<"enregistrer" | "exemple" | "laisser" | null>(null);
  const enregistre = enregistree ? reprendreReglage(enregistree) : VIDE;
  const modifie = !memeReglage(saisie, enregistre);
  useModifications(modifie);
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

  async function laisser() {
    setEnvoi("laisser");
    try {
      await laisserChoisir(classe.id);
      toast.success("Les étudiants choisissent leur page de garde. Vos réglages sont gardés.");
      await invalider();
    } catch {
      toast.error("Le changement n'a pas été enregistré. Réessayez.");
    }
    setEnvoi(null);
  }

  async function reprendre(classeId: string) {
    const source = autres.find((a) => a.reglage.id === classeId);
    if (!source) return;
    const ok =
      !modifie ||
      (await confirmer({
        titre: "Remplacer vos modifications ?",
        description: `La page de « ${source.nom} » remplacera ce que vous venez de saisir et qui n'est pas enregistré.`,
        action: "Remplacer",
        destructive: true,
      }));
    if (!ok) return;
    setSaisie(reprendreReglage(source.reglage));
    setErreur(false);
    toast.info(`Page de « ${source.nom} » recopiée. Vérifiez-la, puis enregistrez.`);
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
            {enregistree?.active
              ? "Vos étudiants la reçoivent dans leur document de départ. Vous pouvez la modifier à tout moment."
              : enregistree
                ? "En ce moment, chaque étudiant choisit son modèle. Vos réglages sont gardés : enregistrez-les pour les utiliser de nouveau."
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
          {autres.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline">
                  <Copy className="size-4" />
                  Reprendre la page d&apos;une autre classe
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {autres.map(({ nom, reglage }) => (
                  <DropdownMenuItem key={reglage.id} onSelect={() => reprendre(reglage.id)}>
                    {nom}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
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
          <div className="space-y-4">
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
            {saisie.cadre !== "aucun" && (
              <ChoixCouleur
                id="couleur-cadre"
                libelle="Couleur du cadre"
                valeur={saisie.couleurCadre}
                onChange={(couleurCadre) => changer({ couleurCadre })}
              />
            )}
            <ChoixCouleur
              id="couleur-filets"
              libelle="Couleur des traits autour du thème"
              valeur={saisie.couleurFilets}
              onChange={(couleurFilets) => changer({ couleurFilets })}
            />
          </div>
          <ChoixModele
            valeur={saisie.modele}
            garde={saisie}
            decor={saisie}
            textes={textes}
            onChange={(m) => changer({ modele: m })}
          />
          {modifie && (
            <p className="text-sm text-muted-foreground">Modifications non enregistrées.</p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={envoi !== null}>
              {envoi === "enregistrer" && <Loader2 className="size-4 animate-spin" />}
              {enregistree && !enregistree.active
                ? "Enregistrer et utiliser cette page"
                : "Enregistrer la page de garde"}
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
                Télécharger le modèle
              </Button>
            )}
            {enregistree?.active && (
              <Button type="button" variant="ghost" disabled={envoi !== null} onClick={laisser}>
                {envoi === "laisser" && <Loader2 className="size-4 animate-spin" />}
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
  classes,
  profil,
}: {
  classe: Classe;
  // Toutes les classes de l'encadreur, celle-ci comprise.
  classes: Classe[];
  profil: ProfilPedagogique | undefined;
}) {
  const { data, isLoading, error } = useApiResource(
    ["reglages-garde", classes.map((c) => c.id)],
    () => chargerReglages(classes.map((c) => c.id))
  );
  if (isLoading) return <Chargement />;
  if (error || data === undefined)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;
  return (
    <Formulaire
      classe={classe}
      profil={profil}
      enregistree={data.find((r) => r.id === classe.id) ?? null}
      autres={classes.flatMap(({ id, nom }) => {
        const reglage = id !== classe.id && data.find((r) => r.id === id);
        return reglage ? [{ nom, reglage }] : [];
      })}
    />
  );
}
