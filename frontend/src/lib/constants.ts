import type { EtatKanban, StatutCommentaire, StatutRegleEvaluee } from "@/types";

export const APP_NAME = "MemoAssistant AI";

export type VarianteBadge =
  "default" | "secondary" | "outline" | "destructive" | "success" | "warning";

export const VARIANTE_ETAT: Record<EtatKanban, VarianteBadge> = {
  a_deposer: "outline",
  depose: "secondary",
  a_revoir: "warning",
  conforme: "success",
};

export const VARIANTE_STATUT_COMMENTAIRE: Record<StatutCommentaire, VarianteBadge> = {
  ouvert: "warning",
  repondu: "secondary",
  clos: "success",
};

export const LIBELLES_STATUT_REGLE: Record<StatutRegleEvaluee, string> = {
  respectee: "Respectée",
  non_respectee: "Non respectée",
  non_evaluee: "Non évaluée",
};

export const VARIANTE_STATUT_REGLE: Record<StatutRegleEvaluee, VarianteBadge> = {
  respectee: "success",
  non_respectee: "destructive",
  non_evaluee: "outline",
};

export interface ElementNavigation {
  href: string;
  label: string;
  icon: string;
}

export const NAV_ENCADRANT: readonly ElementNavigation[] = [
  { href: "/encadrant/dashboard", label: "Tableau de bord", icon: "LayoutDashboard" },
  { href: "/encadrant/etudiants", label: "Suivi des étudiants", icon: "GraduationCap" },
  { href: "/encadrant/profils", label: "Profils pédagogiques", icon: "BookMarked" },
  { href: "/encadrant/pages", label: "Pages standard", icon: "FileText" },
  { href: "/encadrant/regles", label: "Mes règles", icon: "Library" },
  { href: "/encadrant/classes", label: "Classes et groupes", icon: "Users" },
  { href: "/encadrant/emails", label: "E-mails envoyés", icon: "Mail" },
];

export const NAV_ETUDIANT: readonly ElementNavigation[] = [
  { href: "/etudiant/memoire", label: "Mon mémoire", icon: "BookOpen" },
  { href: "/etudiant/document", label: "Document de départ", icon: "FileDown" },
  { href: "/etudiant/suivi", label: "Mon suivi", icon: "FolderKanban" },
  { href: "/etudiant/depot", label: "Déposer un document", icon: "Upload" },
  { href: "/etudiant/commentaires", label: "Commentaires", icon: "MessageSquareText" },
  { href: "/etudiant/versions", label: "Versions et analyses", icon: "History" },
  { href: "/etudiant/activite", label: "Mon activité", icon: "Activity" },
];
