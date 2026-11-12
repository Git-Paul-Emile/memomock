import { redirect } from "next/navigation";

// Écran fusionné dans la page profil pédagogique (onglet « Règles »).
export default function Page() {
  redirect("/encadrant/profil?onglet=regles");
}
