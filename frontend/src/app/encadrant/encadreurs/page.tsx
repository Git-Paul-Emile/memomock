"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { KeyRound, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { RouteGuard } from "@/components/layout/route-guard";
import { Chargement } from "@/components/shared/chargement";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useEncadrant } from "@/context/auth-context";
import { useEspaceEncadrant, useInvalidation } from "@/hooks/use-donnees";
import { apiFind, apiPost } from "@/lib/api";
import { genererMotDePasseProvisoire } from "@/lib/identifiants";
import type { EmailSimule, Encadrant, Utilisateur } from "@/types";

const schema = z.object({
  prenom: z.string().trim().min(1, "Prénom requis").max(80),
  nom: z.string().trim().min(1, "Nom requis").max(80),
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide"),
});
type Formulaire = z.infer<typeof schema>;

function Encadreurs() {
  const encadrant = useEncadrant();
  const { data, isLoading, error } = useEspaceEncadrant(encadrant);
  const invalider = useInvalidation();
  const [cree, setCree] = React.useState<{ email: string; motDePasse: string } | null>(null);
  const form = useForm<Formulaire>({
    resolver: zodResolver(schema),
    defaultValues: { prenom: "", nom: "", email: "" },
  });

  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;

  async function creer(valeurs: Formulaire) {
    const existants = await apiFind<Utilisateur>("users", { email: valeurs.email });
    if (existants.length > 0) {
      form.setError("email", { message: "Cette adresse e-mail est déjà utilisée." });
      return;
    }
    const motDePasse = genererMotDePasseProvisoire();
    await apiPost<Encadrant>("users", {
      role: "encadrant",
      principal: false,
      creeParId: encadrant.id,
      ...valeurs,
      motDePasse,
    });
    await apiPost<EmailSimule>("emails", {
      expediteurId: encadrant.id,
      destinataire: valeurs.email,
      objet: "Votre compte encadreur MemoAssistant AI",
      corps: [
        `Bonjour ${valeurs.prenom},`,
        "",
        `${encadrant.prenom} ${encadrant.nom} vous a créé un compte encadreur sur MemoAssistant AI.`,
        `Connexion (onglet Encadreur) : ${window.location.origin}/login`,
        `E-mail : ${valeurs.email}`,
        `Mot de passe provisoire : ${motDePasse}`,
      ].join("\n"),
    });
    setCree({ email: valeurs.email, motDePasse });
    form.reset();
    toast.success("Compte encadreur créé.");
    await invalider();
  }

  const nbAffectations = (id: string) =>
    data.affectations.filter((a) => a.encadrantId === id).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Encadreurs"
        description="Créez les comptes des encadreurs supplémentaires, puis affectez-les à une classe ou à un groupe depuis la page de la classe."
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Nouvel encadreur</CardTitle>
          <CardDescription>
            Un mot de passe provisoire est généré et transmis par e-mail (envoi simulé).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={form.handleSubmit(creer)}
            className="grid gap-4 md:grid-cols-4 md:items-end"
            noValidate
          >
            {(["prenom", "nom", "email"] as const).map((champ) => (
              <div key={champ} className="space-y-2">
                <Label htmlFor={`enc-${champ}`}>
                  {champ === "prenom" ? "Prénom" : champ === "nom" ? "Nom" : "E-mail"}
                </Label>
                <Input
                  id={`enc-${champ}`}
                  type={champ === "email" ? "email" : "text"}
                  autoComplete="off"
                  aria-invalid={Boolean(form.formState.errors[champ])}
                  {...form.register(champ)}
                />
                {form.formState.errors[champ] && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors[champ]?.message}
                  </p>
                )}
              </div>
            ))}
            <Button type="submit" disabled={form.formState.isSubmitting}>
              <UserPlus className="size-4" />
              Créer le compte
            </Button>
          </form>
          {cree && (
            <div
              className="mt-4 flex gap-2 rounded-md border bg-muted/40 p-3 text-sm"
              role="status"
            >
              <KeyRound className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <p>
                Compte créé pour <strong>{cree.email}</strong>. Mot de passe provisoire :{" "}
                <code className="rounded bg-background px-1 font-mono">{cree.motDePasse}</code>{" "}
                (également visible dans E-mails envoyés).
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Encadreur</TableHead>
              <TableHead>E-mail</TableHead>
              <TableHead>Affectations</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.encadrants.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} className="py-8 text-center text-sm text-muted-foreground">
                  Aucun encadreur supplémentaire (facultatif).
                </TableCell>
              </TableRow>
            )}
            {data.encadrants.map((e) => {
              const n = nbAffectations(e.id);
              return (
                <TableRow key={e.id}>
                  <TableCell className="font-medium">
                    {e.prenom} {e.nom}
                  </TableCell>
                  <TableCell>{e.email}</TableCell>
                  <TableCell>
                    {n === 0 ? "Aucune" : `${n} affectation${n > 1 ? "s" : ""}`}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export default function EncadreursPage() {
  return (
    <RouteGuard allow={["encadrant"]} principalSeulement>
      <Encadreurs />
    </RouteGuard>
  );
}
