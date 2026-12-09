import Link from "next/link";
import { GraduationCap } from "lucide-react";

import { APP_NAME } from "@/lib/constants";

/** Mise en page commune des écrans de connexion et d'inscription. */
export function CadreAuth({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-muted/30 px-4 py-10">
      <Link href="/" className="mb-6 flex items-center gap-2 text-lg font-semibold">
        <GraduationCap className="size-6 text-primary" aria-hidden="true" />
        {APP_NAME}
      </Link>
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
