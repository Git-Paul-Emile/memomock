import { Badge } from "@/components/ui/badge";
import type { OptionRegle } from "@/types";

/** Badges décrivant comment et où une option de règle est vérifiée. */
export function BadgesRegle({ regle }: { regle: OptionRegle }) {
  return (
    <span className="flex flex-wrap gap-1">
      <Badge variant={regle.verification === "automatique" ? "secondary" : "outline"}>
        {regle.verification === "automatique" ? "Contrôle automatique" : "Analyse IA"}
      </Badge>
      <Badge variant="outline">
        {regle.portee === "document" ? "Tout le document" : "Chaque page rédigée"}
      </Badge>
    </span>
  );
}
