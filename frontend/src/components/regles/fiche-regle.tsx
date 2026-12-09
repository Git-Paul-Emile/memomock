import { Badge } from "@/components/ui/badge";
import type { RegleBibliotheque } from "@/types";

/** Badges décrivant comment et où une règle est vérifiée. */
export function BadgesRegle({ regle }: { regle: RegleBibliotheque }) {
  return (
    <span className="flex flex-wrap gap-1">
      <Badge variant={regle.verification === "automatique" ? "secondary" : "outline"}>
        {regle.verification === "automatique" ? "Contrôle automatique" : "Analyse IA"}
      </Badge>
      {regle.categorie === "structure" ? (
        <Badge variant="outline">
          {regle.livrableObligatoireParDefaut ? "Livrable obligatoire" : "Livrable facultatif"}
        </Badge>
      ) : (
        <Badge variant="outline">
          {regle.portee === "document" ? "Tout le document" : "Chaque partie"}
        </Badge>
      )}
    </span>
  );
}
