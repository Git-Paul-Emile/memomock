import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CHAMP_MAX, MINISTERE } from "@/lib/document-depart/page-garde";
import type { PageGarde } from "@/types";

type EnTete = Pick<PageGarde, "enTete" | "ministere">;

/** Case « en-tête officiel » et nom du ministère, pour l'étudiant et pour l'encadreur. */
export function EnTeteOfficiel({
  valeur,
  onChange,
}: {
  valeur: EnTete;
  onChange: (valeur: EnTete) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2">
        <Checkbox
          id="garde-en-tete"
          checked={valeur.enTete ?? false}
          aria-describedby="aide-en-tete"
          onCheckedChange={(coche) =>
            onChange({ enTete: coche === true, ministere: valeur.ministere ?? MINISTERE })
          }
        />
        <div className="space-y-1">
          <Label htmlFor="garde-en-tete">Ajouter l&apos;en-tête officiel</Label>
          <p id="aide-en-tete" className="text-sm text-muted-foreground">
            République du Sénégal, devise et ministère. Suivez l&apos;usage de votre établissement.
          </p>
        </div>
      </div>
      {valeur.enTete && (
        <div className="space-y-2">
          <Label htmlFor="garde-ministere">Ministère (facultatif)</Label>
          <Input
            id="garde-ministere"
            value={valeur.ministere ?? ""}
            maxLength={CHAMP_MAX}
            onChange={(e) => onChange({ enTete: true, ministere: e.target.value })}
          />
        </div>
      )}
    </div>
  );
}
