import Link from "next/link";

import { APP_NAME } from "@/lib/constants";

export function PublicFooter() {
  return (
    <footer className="border-t px-4 py-6 text-sm text-muted-foreground sm:px-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p>{APP_NAME}</p>
        <nav className="flex flex-wrap gap-4" aria-label="Liens légaux">
          <Link href="/conditions-utilisation" className="hover:text-foreground hover:underline">
            Conditions d&apos;utilisation
          </Link>
          <Link href="/confidentialite" className="hover:text-foreground hover:underline">
            Politique de confidentialité
          </Link>
        </nav>
      </div>
    </footer>
  );
}
