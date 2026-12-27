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
      "Il compose un profil pédagogique pour un niveau et une filière : les pages attendues, un plan libre ou imposé, et les règles à respecter (mise en page, méthodologie, langue, citations).",
  },
  {
    icone: Users,
    titre: "Il crée ses classes",
    texte:
      "Il ajoute ses étudiants un par un ou depuis un fichier Excel, contrôlé avant l'import. Chaque étudiant a ses identifiants, et la classe reçoit son profil.",
  },
  {
    icone: FileUp,
    titre: "L'étudiant prépare et dépose",
    texte:
      "Il indique son thème et ses chapitres, puis dépose chaque partie en Word (.docx). L'analyse signale les erreurs, les explique et recommande une correction.",
  },
  {
    icone: FolderKanban,
    titre: "Le mémoire avance jusqu'au bout",
    texte:
      "Chaque livrable est à déposer, déposé, à revoir ou conforme. Quand tout est conforme, document complet compris, le mémoire est terminé. L'encadreur suit tous ses étudiants.",
  },
];

export default function Accueil() {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader />
      <main className="flex-1">
        <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-24">
          <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">
            Suivre les mémoires selon les règles de chaque encadreur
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
            L&apos;IA ne modifie jamais le document et n&apos;attribue pas de note. Elle peut se
            tromper : l&apos;étudiant reste maître de ses corrections, et l&apos;encadreur de son
            jugement.
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
