import { InfoBulle } from "@/components/shared/info-bulle";
import { decrirePortee } from "@/lib/regles/catalogue";
import type { ChoixParametre, OptionRegle, PageStandard } from "@/types";

/** Infobulle : comment et où une option de règle est vérifiée. */
export function InfoVerification({
  option,
  pages,
}: {
  option: OptionRegle;
  pages: Pick<PageStandard, "id" | "modele" | "titre">[];
}) {
  return (
    <InfoBulle sujet={option.libelle}>
      <p className="font-semibold">
        {option.verification === "automatique" ? "Contrôle automatique" : "Analyse par l'IA"}
      </p>
      <p>
        {option.verification === "automatique"
          ? "Vérifié directement dans le fichier ou le texte déposé."
          : "Jugé par l'IA d'après la description."}
      </p>
      <p className="mt-1">Portée : {decrirePortee(option, pages)}.</p>
    </InfoBulle>
  );
}

/** Description d'un choix (ex. norme bibliographique) et exemple. */
export function DescriptionChoix({ choix }: { choix: ChoixParametre }) {
  return (
    <div className="text-sm">
      <p>
        <span className="font-medium">{choix.libelle} : </span>
        {choix.description}
      </p>
      {choix.exemple && (
        <p className="mt-0.5 text-muted-foreground">
          Exemple : <span className="italic">{choix.exemple}</span>
        </p>
      )}
    </div>
  );
}
