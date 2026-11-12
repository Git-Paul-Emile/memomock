"use client";

import * as React from "react";
import { Lock, Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/context/auth-context";
import { useApiResource } from "@/hooks/use-api-resource";
import { useSyncedState } from "@/hooks/use-synced-state";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { apiList, apiPatch } from "@/lib/api";
import { phrasesNormes } from "@/lib/analyse-document";
import { cn } from "@/lib/utils";
import type { ContraintesProfil, NormesEtablissement, ProfilEncadrant } from "@/types";

/**
 * Onglet « Mise en forme » de la page profil pédagogique (`/encadrant/profil`).
 *
 * Complément du profil méthodologique : choix de la norme de citation, du ton académique
 * attendu, de la structure type du document et des règles de mise en forme (police, interligne,
 * nombre de pages, sections obligatoires). Persisté dans `ProfilEncadrant.contraintes` via
 * PATCH `/profils-encadrant/:id`.
 */
const NORMES = [
  { valeur: "apa", label: "APA (7e édition)" },
  { valeur: "iso690", label: "ISO 690" },
  { valeur: "chicago", label: "Chicago" },
  { valeur: "vancouver", label: "Vancouver" },
];

const TONS = [
  { valeur: "formel", label: "Formel" },
  { valeur: "neutre", label: "Neutre académique" },
  { valeur: "accessible", label: "Accessible" },
];

const SECTIONS = [
  "Résumé / Abstract",
  "Remerciements",
  "Table des matières",
  "Bibliographie",
  "Annexes",
];

const CONTRAINTES_PAR_DEFAUT: ContraintesProfil = {
  norme: "apa",
  ton: "neutre",
  pagesMinimum: 40,
  police: "Times New Roman, 12 pt",
  interligne: "1,5",
  marges: "2,5 cm",
  sectionsObligatoires: ["Résumé / Abstract", "Bibliographie"],
  consignesLibres: "",
};

export function OngletContraintes({
  profil,
  onProfilMisAJour,
}: {
  profil: ProfilEncadrant;
  onProfilMisAJour: (profil: ProfilEncadrant) => void;
}) {
  const { user } = useAuth();

  // Normes de l'établissement : les champs « imposés » verrouillent les contraintes
  // correspondantes (spec v2, § 20). Un encadreur indépendant n'en a pas.
  const { data: normes } = useApiResource<NormesEtablissement | null>(
    ["normes-etablissement", user?.etablissementId],
    async () => {
      const res = await apiList<NormesEtablissement>("normes-etablissement", {
        filtres: { etablissementId: user!.etablissementId! },
        limite: 1,
      });
      return res.data[0] ?? null;
    },
    { enabled: !!user?.etablissementId }
  );
  const imposes = new Set(normes?.champsImposes ?? []);
  const reglesImposees = phrasesNormes(normes ?? null).imposees;
  const verrou = (champ: "police" | "interligne" | "marges" | "norme") =>
    champ === "norme"
      ? imposes.has("formatCitation")
      : champ === "police"
        ? imposes.has("police") || imposes.has("taillePolice")
        : champ === "interligne"
          ? imposes.has("interligne")
          : imposes.has("margesCm");

  // Ajustement pendant le rendu plutôt qu'un `useEffect` + `setState` (voir useSyncedState) :
  // mémoïsé sur l'id du profil - les autres onglets modifient aussi l'objet `profil` (règles,
  // ressources...), ce qui ne doit pas écraser une saisie en cours ici.
  const contraintesSource = React.useMemo(
    () => ({ ...CONTRAINTES_PAR_DEFAUT, ...(profil.contraintes ?? {}) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profil.id]
  );
  const [contraintes, setContraintes] = useSyncedState<ContraintesProfil>(
    contraintesSource,
    CONTRAINTES_PAR_DEFAUT
  );
  const [enCours, setEnCours] = React.useState(false);

  const basculerSection = (section: string) => {
    setContraintes((prev) => {
      const actuelles = prev.sectionsObligatoires ?? [];
      return {
        ...prev,
        sectionsObligatoires: actuelles.includes(section)
          ? actuelles.filter((s) => s !== section)
          : [...actuelles, section],
      };
    });
  };

  const enregistrer = async () => {
    setEnCours(true);
    try {
      const profilMisAJour = await apiPatch<ProfilEncadrant>("profils-encadrant", profil.id, {
        contraintes,
      });
      onProfilMisAJour(profilMisAJour);
      toast.success("Contraintes enregistrées. Elles s'appliqueront aux prochaines analyses.");
    } catch {
      toast.error("L'enregistrement a échoué. Réessayez dans quelques instants.");
    } finally {
      setEnCours(false);
    }
  };

  const sectionsObligatoires = contraintes.sectionsObligatoires ?? [];

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Règles formelles que l&apos;IA vérifie automatiquement pour les étudiants de ce profil.
        </p>
        <Button size="sm" className="shrink-0" onClick={enregistrer} disabled={enCours}>
          {enCours ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          Enregistrer
        </Button>
      </div>

      <div className="space-y-6">
        {reglesImposees.length > 0 && (
          <Card className="border-warning/40 bg-warning/5">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Lock className="size-4" />
                Normes imposées par votre établissement
              </CardTitle>
              <CardDescription>
                Elles priment sur vos propres règles et ne peuvent pas être modifiées ici.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {reglesImposees.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Norme de citation & ton</CardTitle>
            <CardDescription>
              Style de citation attendu et registre académique du document.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Norme de citation</Label>
              <Select
                value={contraintes.norme}
                disabled={verrou("norme")}
                onValueChange={(valeur) => setContraintes((prev) => ({ ...prev, norme: valeur }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {NORMES.map((n) => (
                    <SelectItem key={n.valeur} value={n.valeur}>
                      {n.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Ton attendu</Label>
              <Select
                value={contraintes.ton}
                onValueChange={(valeur) => setContraintes((prev) => ({ ...prev, ton: valeur }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TONS.map((t) => (
                    <SelectItem key={t.valeur} value={t.valeur}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Structure & mise en forme</CardTitle>
            <CardDescription>
              Vos règles de mise en page (les champs verrouillés sont imposés par votre
              établissement).
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pages">Nombre de pages minimum</Label>
              <Input
                id="pages"
                type="number"
                value={contraintes.pagesMinimum ?? 0}
                onChange={(e) =>
                  setContraintes((prev) => ({
                    ...prev,
                    pagesMinimum: Number(e.target.value) || 0,
                  }))
                }
                className="w-28"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="police">Police & taille</Label>
              <Input
                id="police"
                disabled={verrou("police")}
                value={contraintes.police ?? ""}
                onChange={(e) => setContraintes((prev) => ({ ...prev, police: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="interligne">Interligne</Label>
              <Input
                id="interligne"
                disabled={verrou("interligne")}
                value={contraintes.interligne ?? ""}
                onChange={(e) =>
                  setContraintes((prev) => ({ ...prev, interligne: e.target.value }))
                }
                className="w-28"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="marges">Marges</Label>
              <Input
                id="marges"
                disabled={verrou("marges")}
                value={contraintes.marges ?? ""}
                onChange={(e) => setContraintes((prev) => ({ ...prev, marges: e.target.value }))}
                className="w-28"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sections obligatoires</CardTitle>
            <CardDescription>
              L&apos;IA signalera l&apos;absence de ces sections dans le mémoire.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {SECTIONS.map((section) => {
              const actif = sectionsObligatoires.includes(section);
              return (
                <div
                  key={section}
                  className={cn(
                    "flex items-center justify-between rounded-lg border p-3 transition-colors",
                    actif && "border-primary/40 bg-primary/5"
                  )}
                >
                  <span className="text-sm">{section}</span>
                  <Switch checked={actif} onCheckedChange={() => basculerSection(section)} />
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Consignes libres</CardTitle>
            <CardDescription>
              Précisions rédigées librement, transmises telles quelles à l&apos;IA.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Textarea
              rows={4}
              value={contraintes.consignesLibres ?? ""}
              onChange={(e) =>
                setContraintes((prev) => ({ ...prev, consignesLibres: e.target.value }))
              }
              placeholder="Ex : Chaque chapitre doit s'ouvrir sur une problématique explicite et se clore sur une transition…"
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
