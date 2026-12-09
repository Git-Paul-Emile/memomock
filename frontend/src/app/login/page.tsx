"use client";

import * as React from "react";
import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { ArrowLeft, Loader2 } from "lucide-react";
import { z } from "zod";

import { CadreAuth } from "@/components/auth/cadre-auth";
import { espaceParDefaut } from "@/components/layout/route-guard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/auth-context";
import { AuthError, trouverClasseParCode } from "@/lib/auth";

const schemaEncadrant = z.object({
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide"),
  motDePasse: z.string().min(1, "Mot de passe requis"),
});

function messageErreur(err: unknown): string {
  return err instanceof AuthError ? err.message : "Connexion impossible pour le moment. Réessayez.";
}

function ConnexionEncadrant() {
  const { connexionEncadrant } = useAuth();
  const router = useRouter();
  const [erreur, setErreur] = React.useState<string | null>(null);
  const form = useForm<z.infer<typeof schemaEncadrant>>({
    resolver: zodResolver(schemaEncadrant),
    defaultValues: { email: "", motDePasse: "" },
  });

  async function soumettre(valeurs: z.infer<typeof schemaEncadrant>) {
    setErreur(null);
    try {
      const u = await connexionEncadrant(valeurs.email, valeurs.motDePasse);
      router.replace(espaceParDefaut(u.role));
    } catch (err) {
      setErreur(messageErreur(err));
    }
  }

  return (
    <form onSubmit={form.handleSubmit(soumettre)} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="email">Adresse e-mail</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          aria-invalid={Boolean(form.formState.errors.email)}
          {...form.register("email")}
        />
        {form.formState.errors.email && (
          <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="motDePasse">Mot de passe</Label>
        <PasswordInput
          id="motDePasse"
          autoComplete="current-password"
          {...form.register("motDePasse")}
        />
        {form.formState.errors.motDePasse && (
          <p className="text-xs text-destructive">{form.formState.errors.motDePasse.message}</p>
        )}
      </div>
      {erreur && (
        <p role="alert" className="text-sm text-destructive">
          {erreur}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting && <Loader2 className="size-4 animate-spin" />}
        Se connecter
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Pas encore de compte ?{" "}
        <Link href="/register" className="font-medium text-primary hover:underline">
          Créer un compte encadreur
        </Link>
      </p>
    </form>
  );
}

function ConnexionEtudiant() {
  const { connexionEtudiant } = useAuth();
  const router = useRouter();
  const [classe, setClasse] = React.useState<{ id: string; nom: string; code: string } | null>(
    null
  );
  const [code, setCode] = React.useState("");
  const [identifiant, setIdentifiant] = React.useState("");
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [envoi, setEnvoi] = React.useState(false);

  async function etapeClasse(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    if (!code.trim()) return setErreur("Saisissez l'identifiant de votre classe.");
    setEnvoi(true);
    try {
      setClasse(await trouverClasseParCode(code));
    } catch (err) {
      setErreur(messageErreur(err));
    } finally {
      setEnvoi(false);
    }
  }

  async function etapeIdentifiant(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    if (!identifiant.trim()) return setErreur("Saisissez votre identifiant personnel.");
    setEnvoi(true);
    try {
      const u = await connexionEtudiant(classe!.id, identifiant);
      router.replace(espaceParDefaut(u.role));
    } catch (err) {
      setErreur(messageErreur(err));
    } finally {
      setEnvoi(false);
    }
  }

  if (!classe) {
    return (
      <form onSubmit={etapeClasse} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="code-classe">Identifiant de la classe</Label>
          <Input
            id="code-classe"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="CL-XXXXXX"
            autoComplete="off"
            autoCapitalize="characters"
            className="font-mono uppercase"
          />
          <p className="text-xs text-muted-foreground">
            Il figure dans l&apos;e-mail contenant vos identifiants.
          </p>
        </div>
        {erreur && (
          <p role="alert" className="text-sm text-destructive">
            {erreur}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={envoi}>
          {envoi && <Loader2 className="size-4 animate-spin" />}
          Continuer
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={etapeIdentifiant} className="space-y-4" noValidate>
      <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm">
        <span>
          Classe : <span className="font-medium">{classe.nom}</span>
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setClasse(null);
            setIdentifiant("");
            setErreur(null);
          }}
        >
          <ArrowLeft className="size-4" />
          Changer
        </Button>
      </div>
      <div className="space-y-2">
        <Label htmlFor="identifiant">Identifiant personnel</Label>
        <PasswordInput
          id="identifiant"
          value={identifiant}
          onChange={(e) => setIdentifiant(e.target.value)}
          placeholder="ET-XXXXXXXXXX"
          autoComplete="off"
          className="font-mono uppercase"
        />
      </div>
      {erreur && (
        <p role="alert" className="text-sm text-destructive">
          {erreur}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={envoi}>
        {envoi && <Loader2 className="size-4 animate-spin" />}
        Se connecter
      </Button>
    </form>
  );
}

function Connexion() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const espace = useSearchParams().get("espace") === "etudiant" ? "etudiant" : "encadrant";

  React.useEffect(() => {
    if (!isLoading && user) router.replace(espaceParDefaut(user.role));
  }, [isLoading, user, router]);

  return (
    <CadreAuth>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Connexion</CardTitle>
          <CardDescription>Choisissez votre espace.</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue={espace}>
            <TabsList className="mb-4 grid w-full grid-cols-2">
              <TabsTrigger value="encadrant">Encadreur</TabsTrigger>
              <TabsTrigger value="etudiant">Étudiant</TabsTrigger>
            </TabsList>
            <TabsContent value="encadrant">
              <ConnexionEncadrant />
            </TabsContent>
            <TabsContent value="etudiant">
              <ConnexionEtudiant />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </CadreAuth>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <Connexion />
    </Suspense>
  );
}
