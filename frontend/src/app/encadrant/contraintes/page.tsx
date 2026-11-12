import { redirect } from "next/navigation";

// Écran fusionné dans la page profil pédagogique (onglet « Mise en forme »).
export default function Page() {
  redirect("/encadrant/profil?onglet=contraintes");
}
