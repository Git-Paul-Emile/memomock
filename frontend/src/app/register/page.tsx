"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { z } from "zod";

import { CadreAuth } from "@/components/auth/cadre-auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { useAuth } from "@/context/auth-context";
import { AuthError } from "@/lib/auth";

const schema = z
  .object({
    prenom: z.string().trim().min(1, "Prénom requis").max(80),
    nom: z.string().trim().min(1, "Nom requis").max(80),
    email: z.string().trim().toLowerCase().email("Adresse e-mail invalide"),
    motDePasse: z.string().min(8, "8 caractères minimum").max(128),
    confirmation: z.string(),
  })
  .refine((v) => v.motDePasse === v.confirmation, {
    path: ["confirmation"],
    message: "Les mots de passe ne correspondent pas",
  });

type Formulaire = z.infer<typeof schema>;

export default function RegisterPage() {
  const { inscription } = useAuth();
  const router = useRouter();
  const [erreur, setErreur] = React.useState<string | null>(null);
  const form = useForm<Formulaire>({
    resolver: zodResolver(schema),
    defaultValues: { prenom: "", nom: "", email: "", motDePasse: "", confirmation: "" },
  });
  const e = form.formState.errors;

  async function soumettre({ confirmation: _confirmation, ...valeurs }: Formulaire) {
    setErreur(null);
    try {
      await inscription(valeurs);
      router.replace("/encadrant/dashboard");
    } catch (err) {
      setErreur(
        err instanceof AuthError ? err.message : "Inscription impossible pour le moment. Réessayez."
      );
    }
  }

  return (
    <CadreAuth>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Créer un compte encadreur</CardTitle>
          <CardDescription>
            Les étudiants n&apos;ont pas besoin de s&apos;inscrire : leurs comptes sont créés lors
            de l&apos;import de la classe.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={form.handleSubmit(soumettre)} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="prenom">Prénom</Label>
                <Input
                  id="prenom"
                  autoComplete="given-name"
                  aria-invalid={Boolean(e.prenom)}
                  {...form.register("prenom")}
                />
                {e.prenom && <p className="text-xs text-destructive">{e.prenom.message}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="nom">Nom</Label>
                <Input
                  id="nom"
                  autoComplete="family-name"
                  aria-invalid={Boolean(e.nom)}
                  {...form.register("nom")}
                />
                {e.nom && <p className="text-xs text-destructive">{e.nom.message}</p>}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Adresse e-mail</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                aria-invalid={Boolean(e.email)}
                {...form.register("email")}
              />
              {e.email && <p className="text-xs text-destructive">{e.email.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="motDePasse">Mot de passe</Label>
              <PasswordInput
                id="motDePasse"
                autoComplete="new-password"
                {...form.register("motDePasse")}
              />
              {e.motDePasse && <p className="text-xs text-destructive">{e.motDePasse.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmation">Confirmation du mot de passe</Label>
              <PasswordInput
                id="confirmation"
                autoComplete="new-password"
                {...form.register("confirmation")}
              />
              {e.confirmation && (
                <p className="text-xs text-destructive">{e.confirmation.message}</p>
              )}
            </div>
            {erreur && (
              <p role="alert" className="text-sm text-destructive">
                {erreur}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Loader2 className="size-4 animate-spin" />}
              Créer mon compte
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              Déjà inscrit ?{" "}
              <Link href="/login" className="font-medium text-primary hover:underline">
                Se connecter
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </CadreAuth>
  );
}
