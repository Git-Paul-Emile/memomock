import { redirect } from "next/navigation";

// Écran fusionné dans « Mes classes » (onglet « Invitations »).
export default function Page() {
  redirect("/encadrant/classes?onglet=invitations");
}
