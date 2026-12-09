import { PublicFooter } from "@/components/marketing/public-footer";
import { PublicHeader } from "@/components/marketing/public-header";
import { APP_NAME } from "@/lib/constants";

export const metadata = { title: `Politique de confidentialité - ${APP_NAME}` };

export default function ConfidentialitePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-10 text-sm leading-relaxed sm:px-6">
        <h1 className="text-2xl font-semibold">Politique de confidentialité</h1>
        <p className="text-muted-foreground">Version de démonstration (MVP).</p>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Données traitées</h2>
          <ul className="list-inside list-disc space-y-1">
            <li>Encadreurs : nom, prénom, adresse e-mail, mot de passe.</li>
            <li>
              Étudiants (fournis par l&apos;encadreur lors de l&apos;import) : nom, prénom, adresse
              e-mail, classe, groupe.
            </li>
            <li>Documents déposés, texte extrait et résultats des analyses.</li>
          </ul>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Finalité</h2>
          <p>
            Ces données servent uniquement au suivi pédagogique : analyse des dépôts et affichage de
            l&apos;avancement.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Qui voit quoi</h2>
          <p>
            Un étudiant ne voit que son propre travail. Un encadreur voit les étudiants de ses
            classes, ou ceux des classes et groupes auxquels il est affecté.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Analyse par l&apos;IA</h2>
          <p>
            Lorsque l&apos;analyse par intelligence artificielle est activée, le texte des parties à
            évaluer est transmis à l&apos;API Gemini de Google, qui agit comme sous-traitant. Le
            fichier lui-même n&apos;est pas transmis.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Stockage dans cette démonstration</h2>
          <p>
            Dans cette version de démonstration, les données sont conservées dans le navigateur
            utilisé (stockage local), et les fichiers déposés dans la base IndexedDB de ce
            navigateur. Aucun e-mail n&apos;est réellement envoyé.
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
