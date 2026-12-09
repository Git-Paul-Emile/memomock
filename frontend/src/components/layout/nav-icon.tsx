import {
  BookMarked,
  FolderKanban,
  GraduationCap,
  History,
  LayoutDashboard,
  Library,
  Mail,
  Upload,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  BookMarked,
  FolderKanban,
  GraduationCap,
  History,
  LayoutDashboard,
  Library,
  Mail,
  Upload,
  UserCog,
  Users,
};

export function NavIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? LayoutDashboard;
  return <Icon className={className} aria-hidden="true" />;
}
