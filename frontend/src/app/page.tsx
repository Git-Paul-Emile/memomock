import Link from "next/link";
import { BookMarked, FileUp, FolderKanban, Users } from "lucide-react";

import { PublicFooter } from "@/components/marketing/public-footer";
import { PublicHeader } from "@/components/marketing/public-header";
import { Button } from "@/components/ui/button";

const ETAPES = [
  {
    icone: BookMarked,
    titre: "L'encadreur définit ses exigences",
    texte:
      "Il compose un profil pédagogique (niveau, filière) en choisissant des règles dans une bibliothèque : structure, mise en page, méthodologie, langue, citations.",
  },
  {
    icone: Users,
    titre: "Il importe ses classes",
    texte:
      "Un fichier Excel suffit : les données sont contrôlées avant import, puis chaque étudiant reçoit ses identifiants. Les classes peuvent être réparties en groupes.",
  },
  {
    icone: FileUp,
    titre: "L'étudiant dépose son travail",
    texte:
      "Document complet ou partie par partie. Chaque dépôt est analysé selon le profil de sa classe : règle concernée, erreur, emplacement, explication et correction proposée.",
  },
  {
    icone: FolderKanban,
    titre: "Le suivi se met à jour seul",
    texte:
      "Un Kanban par étudiant indique l'état de chaque livrable : à déposer, déposé, à revoir, conforme. L'encadreur suit l'avancement de tous ses étudiants.",
  },
];

export default function Accueil() {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader />
      <main className="flex-1">
        <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-24">
          <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">
            Suivre les mémoires et rapports selon les règles de chaque encadreur
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
            MemoAssistant AI analyse les travaux déposés par les étudiants au regard des exigences
            pédagogiques fixées par leur encadreur, signale les écarts et suit la progression de
            chaque livrable.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" asChild>
              <Link href="/register">Créer un compte encadreur</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/login?espace=etudiant">Je suis étudiant</Link>
            </Button>
          </div>
        </section>
        <section className="border-t bg-muted/30">
          <ol className="mx-auto grid max-w-5xl gap-8 px-4 py-16 sm:grid-cols-2 sm:px-6">
            {ETAPES.map(({ icone: Icone, titre, texte }, i) => (
              <li key={titre} className="flex gap-4">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-background">
                  <Icone className="size-5 text-primary" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-semibold">
                    {i + 1}. {titre}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">{texte}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section className="mx-auto max-w-5xl px-4 py-12 text-sm text-muted-foreground sm:px-6">
          <p>
            L&apos;IA ne modifie jamais le document et n&apos;attribue pas de note : elle signale
            les règles non respectées et propose des corrections, que l&apos;étudiant applique avant
            de déposer une nouvelle version.
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
