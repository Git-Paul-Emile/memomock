import { PublicFooter } from "@/components/marketing/public-footer";
import { PublicHeader } from "@/components/marketing/public-header";
import { APP_NAME } from "@/lib/constants";

export const metadata = { title: `Conditions d'utilisation - ${APP_NAME}` };

export default function ConditionsUtilisationPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-10 text-sm leading-relaxed sm:px-6">
        <h1 className="text-2xl font-semibold">Conditions d&apos;utilisation</h1>
        <p className="text-muted-foreground">Version de démonstration (MVP).</p>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Objet du service</h2>
          <p>
            {APP_NAME} permet à un encadreur de définir des règles pédagogiques et à ses étudiants
            de déposer leurs travaux académiques pour qu&apos;ils soient analysés au regard de ces
            règles.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Rôle de l&apos;analyse automatique</h2>
          <p>
            L&apos;analyse signale des écarts aux règles sélectionnées par l&apos;encadreur et
            propose des corrections. Elle peut se tromper, ne modifie jamais le document et ne
            constitue ni une note ni une validation académique. Les règles qui n&apos;ont pas pu
            être évaluées sont indiquées comme telles. L&apos;état « Terminé » signifie que toutes
            les règles vérifiées sont respectées ; il ne remplace pas la décision de
            l&apos;encadreur.
          </p>
          <p>
            La page d&apos;activité décrit les dépôts d&apos;un étudiant. Elle ne prouve pas qui a
            rédigé un texte et ne suffit pas à fonder une décision sur ce point.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Comptes</h2>
          <p>
            L&apos;encadreur est responsable des comptes étudiants qu&apos;il crée et de la
            diffusion des identifiants. Chaque utilisateur garde ses identifiants confidentiels.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Contenus déposés</h2>
          <p>
            L&apos;étudiant reste auteur de ses travaux. Il ne dépose que des documents dont il est
            l&apos;auteur ou qu&apos;il est autorisé à transmettre.
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
