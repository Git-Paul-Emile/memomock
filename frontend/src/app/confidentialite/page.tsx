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
            <li>
              Informations de la page de garde, si l&apos;étudiant crée son document de départ :
              établissement, faculté, encadreur, année.
            </li>
            <li>Documents déposés, texte extrait et résultats des analyses.</li>
            <li>
              Commentaires de l&apos;encadreur, avec le passage concerné, et réponses de
              l&apos;étudiant.
            </li>
            <li>
              Dates limites et page de garde (établissement, logos) fixées par l&apos;encadreur pour
              sa classe.
            </li>
            <li>
              Dates de tous les dépôts. Elles sont gardées même quand le texte d&apos;une ancienne
              version est effacé.
            </li>
          </ul>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Finalité</h2>
          <p>
            Ces données servent uniquement au suivi pédagogique : analyse des dépôts, commentaires
            et affichage de l&apos;avancement.
          </p>
          <p>
            La page d&apos;activité est calculée à partir des dépôts et des commentaires : dates,
            texte changé, corrections. Elle ne mesure pas le temps passé sur le mémoire et ne dit
            pas qui a rédigé le texte.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Qui voit quoi</h2>
          <p>
            Un étudiant ne voit que son propre travail. Un encadreur ne voit que les étudiants de
            ses classes, avec leur thème, leur plan, leurs dépôts, leurs analyses et leur activité.
            L&apos;étudiant voit les mêmes chiffres d&apos;activité que son encadreur.
          </p>
          <p>
            Les commentaires sont lus par l&apos;encadreur et par l&apos;étudiant concerné. Les
            dates limites et la page de garde de la classe sont visibles par toute la classe.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Analyse par l&apos;IA</h2>
          <p>
            Lorsque l&apos;analyse par intelligence artificielle est activée, le texte des parties à
            évaluer est transmis à l&apos;API Gemini de Google, avec le thème, le plan, le niveau et
            la filière. Le fichier lui-même n&apos;est pas transmis. Le compte de l&apos;étudiant ne
            l&apos;est pas non plus, mais son texte peut contenir des noms, par exemple sur la page
            de garde. Les commentaires et les réponses ne sont pas transmis.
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
            L&apos;encadreur peut supprimer un étudiant ou une classe : comptes, thèmes, pages de
            garde, dépôts, textes, analyses et commentaires sont alors effacés. Les dates limites et
            les logos disparaissent avec la classe. Les fichiers Word restent dans le navigateur où
            ils ont été déposés, jusqu&apos;à l&apos;effacement de ses données.
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
