import { redirect } from "next/navigation";

// Écran fusionné dans la page profil pédagogique (onglet « Grille d'évaluation »).
export default function Page() {
  redirect("/encadrant/profil?onglet=grille");
}
