import Link from "next/link";
import { GraduationCap } from "lucide-react";

import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/constants";

/** En-tête des pages publiques. */
export function PublicHeader() {
  return (
    <header className="flex items-center justify-between gap-2 border-b px-4 py-4 sm:px-6">
      <Link href="/" className="flex items-center gap-2 whitespace-nowrap font-semibold sm:text-lg">
        <GraduationCap className="size-6 shrink-0 text-primary" aria-hidden="true" />
        {APP_NAME}
      </Link>
      <div className="flex items-center gap-2">
        <Button variant="ghost" asChild>
          <Link href="/login">Se connecter</Link>
        </Button>
        <Button className="hidden sm:inline-flex" asChild>
          <Link href="/register">Créer un compte encadreur</Link>
        </Button>
      </div>
    </header>
  );
}
