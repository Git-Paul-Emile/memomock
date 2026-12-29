"use client";

import * as React from "react";
import Link from "next/link";
import { GraduationCap, Search } from "lucide-react";

import { Chargement } from "@/components/shared/chargement";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useEncadrant } from "@/context/auth-context";
import { situationEtudiant, useEspaceEncadrant } from "@/hooks/use-donnees";
import { formatDate } from "@/lib/utils";

const TOUS = "tous";

type Situation = ReturnType<typeof situationEtudiant>;
const SITUATIONS: { valeur: string; libelle: string; garde: (s: Situation) => boolean }[] = [
  { valeur: "en-retard", libelle: "En retard", garde: (s) => Boolean(s?.retards) },
  {
    valeur: "reponses",
    libelle: "Réponses à vérifier",
    garde: (s) => Boolean(s?.reponses),
  },
  { valeur: "termines", libelle: "Mémoires terminés", garde: (s) => Boolean(s?.termine) },
  { valeur: "en-cours", libelle: "Mémoires en cours", garde: (s) => Boolean(s && !s.termine) },
  {
    valeur: "a-completer",
    libelle: "Thème ou plan à compléter",
    garde: (s) => Boolean(s?.aCompleter),
  },
];

export default function SuiviEtudiantsPage() {
  const encadrant = useEncadrant();
  const { data, isLoading, error } = useEspaceEncadrant(encadrant);
  const [classeId, setClasseId] = React.useState(TOUS);
  const [groupeId, setGroupeId] = React.useState(TOUS);
  const [situation, setSituation] = React.useState(TOUS);
  const [recherche, setRecherche] = React.useState("");

  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;

  const groupesFiltrables = data.groupes.filter(
    (g) => classeId === TOUS || g.classeId === classeId
  );
  const terme = recherche.trim().toLowerCase();
  const lignes = data.etudiants
    .filter((e) => classeId === TOUS || e.classeId === classeId)
    .filter((e) => groupeId === TOUS || e.groupeId === groupeId)
    .filter((e) => !terme || `${e.prenom} ${e.nom} ${e.email}`.toLowerCase().includes(terme))
    .map((e) => {
      const classe = data.classes.find((c) => c.id === e.classeId);
      const p = situationEtudiant(data, e);
      const dernier = data.depots
        .filter((d) => d.etudiantId === e.id)
        .sort((a, b) => b.numero - a.numero)[0];
      return {
        etudiant: e,
        classe,
        groupe: data.groupes.find((g) => g.id === e.groupeId),
        p,
        dernier,
      };
    })
    .filter(({ p }) => SITUATIONS.find((s) => s.valeur === situation)?.garde(p) ?? true);

  return (
    <div>
      <PageHeader title="Suivi des étudiants" description="Étudiants de vos classes." />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative sm:w-72">
          <Search
            className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Nom, prénom ou e-mail"
            aria-label="Rechercher un étudiant"
            className="pl-8"
          />
        </div>
        <Select
          value={classeId}
          onValueChange={(v) => {
            setClasseId(v);
            setGroupeId(TOUS);
          }}
        >
          <SelectTrigger className="sm:w-56" aria-label="Filtrer par classe">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TOUS}>Toutes les classes</SelectItem>
            {data.classes.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.nom}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={situation} onValueChange={setSituation}>
          <SelectTrigger className="sm:w-60" aria-label="Filtrer par situation">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TOUS}>Toutes les situations</SelectItem>
            {SITUATIONS.map((s) => (
              <SelectItem key={s.valeur} value={s.valeur}>
                {s.libelle}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {groupesFiltrables.length > 0 && (
          <Select value={groupeId} onValueChange={setGroupeId}>
            <SelectTrigger className="sm:w-48" aria-label="Filtrer par groupe">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TOUS}>Tous les groupes</SelectItem>
              {groupesFiltrables.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {data.classes.length > 1 && classeId === TOUS
                    ? `${data.classes.find((c) => c.id === g.classeId)?.nom} · ${g.nom}`
                    : g.nom}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {data.etudiants.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Aucun étudiant suivi"
          description="Importez une classe pour commencer le suivi."
        />
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Étudiant</TableHead>
                <TableHead>Classe / groupe</TableHead>
                <TableHead>Thème</TableHead>
                <TableHead className="w-56">Avancement</TableHead>
                <TableHead>À revoir</TableHead>
                <TableHead>Dernier dépôt</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lignes.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                    Aucun étudiant ne correspond aux filtres.
                  </TableCell>
                </TableRow>
              )}
              {lignes.map(({ etudiant, classe, groupe, p, dernier }) => (
                <TableRow key={etudiant.id}>
                  <TableCell>
                    <Link
                      href={`/encadrant/etudiants/${etudiant.id}`}
                      className="font-medium hover:underline"
                    >
                      {etudiant.prenom} {etudiant.nom}
                    </Link>
                    <div className="text-xs text-muted-foreground">{etudiant.email}</div>
                  </TableCell>
                  <TableCell>
                    <div>{classe?.nom}</div>
                    <div className="text-xs text-muted-foreground">
                      {groupe?.nom ?? "Sans groupe"}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-64 whitespace-normal text-sm">
                    {p?.theme && <p className="line-clamp-2">{p.theme}</p>}
                    {p?.aCompleter && <Badge variant="warning">Thème ou plan à compléter</Badge>}
                  </TableCell>
                  <TableCell>
                    {p?.termine ? (
                      <Badge variant="success">Terminé</Badge>
                    ) : p ? (
                      <div className="flex items-center gap-2">
                        <Progress
                          value={p.pourcentage}
                          className="flex-1"
                          aria-label="Avancement"
                        />
                        <span className="text-xs tabular-nums">{p.pourcentage} %</span>
                      </div>
                    ) : (
                      <Badge variant="outline">Classe sans profil</Badge>
                    )}
                    {p && p.retards > 0 && (
                      <p className="mt-1 text-xs font-medium text-destructive">
                        {`${p.retards} livrable${p.retards > 1 ? "s" : ""} en retard`}
                      </p>
                    )}
                  </TableCell>
                  <TableCell>
                    {p && p.aRevoir > 0 ? <Badge variant="warning">{p.aRevoir}</Badge> : "—"}
                    {p && p.reponses > 0 && (
                      <p className="mt-1 text-xs font-medium">
                        {`${p.reponses} réponse${p.reponses > 1 ? "s" : ""} à vérifier`}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">
                    {dernier ? `v${dernier.numero} · ${formatDate(dernier.createdAt)}` : "Aucun"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
