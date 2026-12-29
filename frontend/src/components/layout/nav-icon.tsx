import {
  Activity,
  BookMarked,
  BookOpen,
  FileDown,
  FileText,
  FolderKanban,
  GraduationCap,
  History,
  LayoutDashboard,
  Library,
  Mail,
  MessageSquareText,
  Upload,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  Activity,
  BookMarked,
  BookOpen,
  FileDown,
  FileText,
  FolderKanban,
  GraduationCap,
  History,
  LayoutDashboard,
  Library,
  Mail,
  MessageSquareText,
  Upload,
  UserCog,
  Users,
};

export function NavIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? LayoutDashboard;
  return <Icon className={className} aria-hidden="true" />;
}
