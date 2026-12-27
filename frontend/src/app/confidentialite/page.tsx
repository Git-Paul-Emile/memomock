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
              Étudiants (saisis ou importés par l&apos;encadreur) : nom, prénom, adresse e-mail,
              classe, groupe.
            </li>
            <li>Thème et plan du mémoire, saisis par l&apos;étudiant.</li>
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
            Un étudiant ne voit que son propre travail. Un encadreur ne voit que les étudiants de
            ses classes, avec leur thème, leur plan, leurs dépôts et leurs analyses.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Analyse par l&apos;IA</h2>
          <p>
            Lorsque l&apos;analyse par intelligence artificielle est activée, le texte des parties à
            évaluer est transmis à l&apos;API Gemini de Google, avec le thème, le plan, le niveau et
            la filière. Le fichier lui-même n&apos;est pas transmis. Le compte de l&apos;étudiant ne
            l&apos;est pas non plus, mais son texte peut contenir des noms, par exemple sur la page
            de garde.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Stockage dans cette démonstration</h2>
          <p>
            Selon l&apos;installation, les données sont conservées dans un fichier de
            l&apos;ordinateur qui héberge la démonstration, ou dans le navigateur utilisé. Les
            fichiers Word déposés restent dans le navigateur de l&apos;étudiant. Aucun e-mail
            n&apos;est réellement envoyé.
          </p>
          <p>
            Cette version n&apos;est pas protégée comme un service en ligne : les mots de passe, par
            exemple, ne sont pas chiffrés. N&apos;y saisissez ni mot de passe déjà utilisé ailleurs,
            ni donnée sensible.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Suppression</h2>
          <p>
            L&apos;encadreur peut supprimer un étudiant ou une classe : comptes, thèmes, dépôts,
            textes et analyses sont alors effacés. Les fichiers Word restent dans le navigateur où
            ils ont été déposés, jusqu&apos;à l&apos;effacement de ses données.
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
