"use client";

import Link from "next/link";
import { Download, FileSpreadsheet, Users } from "lucide-react";

import { Chargement } from "@/components/shared/chargement";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useEncadrant } from "@/context/auth-context";
import { useEspaceEncadrant } from "@/hooks/use-donnees";
import { DialogueNouvelleClasse } from "@/components/classes/dialogue-nouvelle-classe";
import { telechargerModele } from "@/lib/import/modele";

function ListeClasses() {
  const encadrant = useEncadrant();
  const { data, isLoading, error } = useEspaceEncadrant(encadrant);
  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;
  const actions = (
    <>
      <Button variant="outline" onClick={telechargerModele}>
        <Download className="size-4" />
        Modèle Excel
      </Button>
      <Button variant="outline" asChild>
        <Link href="/encadrant/classes/import">
          <FileSpreadsheet className="size-4" />
          Importer un fichier Excel
        </Link>
      </Button>
      <DialogueNouvelleClasse encadrantId={encadrant.id} />
    </>
  );

  return (
    <div>
      <PageHeader
        title="Classes et groupes"
        description="Créez vos classes une à une ou importez-les depuis Excel, puis associez-leur un profil et, si besoin, répartissez les étudiants en groupes."
        actions={actions}
      />
      {data.classes.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Aucune classe"
          description="Créez une classe et ajoutez vos étudiants un par un, ou importez-les tous en une fois depuis le modèle Excel (une ligne par étudiant)."
          action={<div className="flex flex-wrap justify-center gap-2">{actions}</div>}
        />
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Classe</TableHead>
                <TableHead>Identifiant</TableHead>
                <TableHead>Étudiants</TableHead>
                <TableHead>Groupes</TableHead>
                <TableHead>Profil pédagogique</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.classes.map((classe) => {
                const profil = data.profils.find((p) => p.id === classe.profilId);
                return (
                  <TableRow key={classe.id}>
                    <TableCell>
                      <Link
                        href={`/encadrant/classes/${classe.id}`}
                        className="font-medium hover:underline"
                      >
                        {classe.nom}
                      </Link>
                    </TableCell>
                    <TableCell className="font-mono text-sm">{classe.code}</TableCell>
                    <TableCell>
                      {data.etudiants.filter((e) => e.classeId === classe.id).length}
                    </TableCell>
                    <TableCell>
                      {data.groupes.filter((g) => g.classeId === classe.id).length || "—"}
                    </TableCell>
                    <TableCell>
                      {profil ? profil.nom : <Badge variant="warning">À associer</Badge>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

export default function ClassesPage() {
  return <ListeClasses />;
}
