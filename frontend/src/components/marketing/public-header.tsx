"use client";

import * as React from "react";
import Link from "next/link";
import { GraduationCap, Menu } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { APP_NAME } from "@/lib/constants";

const LIENS = [
  { href: "/comment-ca-marche", label: "Comment ça marche" },
  { href: "/pour-etudiants", label: "Étudiants" },
  { href: "/pour-encadreurs", label: "Encadreurs" },
  { href: "/tarification", label: "Tarification" },
  { href: "/faq", label: "FAQ" },
];

/**
 * En-tête commun aux pages publiques : navigation + connexion/inscription. Sous le point de
 * rupture `lg`, la navigation passe dans un menu latéral (sinon elle serait inaccessible sur
 * téléphone).
 */
export function PublicHeader() {
  const [menuOuvert, setMenuOuvert] = React.useState(false);

  return (
    <header className="flex items-center justify-between gap-2 border-b px-3 py-4 sm:gap-3 sm:px-6">
      <div className="flex items-center gap-1 sm:gap-2">
        <Sheet open={menuOuvert} onOpenChange={setMenuOuvert}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Ouvrir le menu de navigation"
            >
              <Menu className="size-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 p-0">
            <SheetHeader className="border-b">
              <SheetTitle className="flex items-center gap-2">
                <GraduationCap className="size-5 text-primary" />
                {APP_NAME}
              </SheetTitle>
            </SheetHeader>
            <nav className="flex flex-col gap-1 p-3">
              {LIENS.map((lien) => (
                <Link
                  key={lien.href}
                  href={lien.href}
                  onClick={() => setMenuOuvert(false)}
                  className="rounded-md px-3 py-2 text-sm font-medium hover:bg-accent"
                >
                  {lien.label}
                </Link>
              ))}
              <Link
                href="/login"
                onClick={() => setMenuOuvert(false)}
                className="rounded-md px-3 py-2 text-sm font-medium hover:bg-accent sm:hidden"
              >
                Se connecter
              </Link>
            </nav>
          </SheetContent>
        </Sheet>
        <Link
          href="/"
          className="flex items-center gap-2 whitespace-nowrap text-base font-semibold sm:text-lg"
        >
          <GraduationCap className="size-6 shrink-0 text-primary" />
          {APP_NAME}
        </Link>
      </div>
      <nav className="hidden flex-wrap items-center gap-5 text-sm text-muted-foreground lg:flex">
        {LIENS.map((lien) => (
          <Link key={lien.href} href={lien.href} className="hover:text-foreground">
            {lien.label}
          </Link>
        ))}
      </nav>
      <div className="flex items-center gap-2">
        <Button variant="ghost" className="hidden sm:inline-flex" asChild>
          <Link href="/login">Se connecter</Link>
        </Button>
        <Button className="px-3 sm:px-4" asChild>
          <Link href="/register">Créer un compte</Link>
        </Button>
      </div>
    </header>
  );
}
