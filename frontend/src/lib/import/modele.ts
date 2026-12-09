import { telecharger } from "@/lib/stockage-fichiers";

import { ecrireXlsx, genererModeleImport } from "./xlsx";
import type { IdentifiantsGeneres } from "./service";

export async function telechargerModele() {
  telecharger(await genererModeleImport(), "modele-import-etudiants.xlsx");
}

/** Export des identifiants générés (à conserver ou à transmettre par un autre canal). */
export async function telechargerIdentifiants(identifiants: IdentifiantsGeneres[]) {
  const blob = await ecrireXlsx([
    {
      nom: "Identifiants",
      lignes: [
        ["Classe", "Identifiant de classe", "Nom", "Prénom", "E-mail", "Identifiant personnel"],
        ...identifiants.map((i) => [
          i.classe,
          i.codeClasse,
          i.nom,
          i.prenom,
          i.email,
          i.identifiant,
        ]),
      ],
    },
  ]);
  telecharger(blob, "identifiants-etudiants.xlsx");
}
