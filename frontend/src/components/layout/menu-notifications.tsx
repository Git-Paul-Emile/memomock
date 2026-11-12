"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Loader2 } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/context/auth-context";
import { useNotificationsNonLuesCount } from "@/hooks/use-notifications";
import { IconeNotification, lienNotification } from "@/components/notifications/icone-notification";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { apiList, apiPatch } from "@/lib/api";
import { cn, formatDateTime } from "@/lib/utils";
import type { Notification } from "@/types";

const NOMBRE_RECENTES = 5;

/**
 * Cloche de l'en-tête : ouvre un menu avec les notifications les plus récentes, et un lien vers
 * la page complète. Clé de requête sous la racine `["notifications"]` (voir
 * hooks/use-notifications.ts) : marquer une notification comme lue rafraîchit aussi le badge.
 */
export function MenuNotifications() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { total: nonLues } = useNotificationsNonLuesCount(user?.id);

  const { data, isLoading } = useQuery({
    queryKey: ["notifications", "recentes", user?.id],
    queryFn: () =>
      apiList<Notification>("notifications", {
        filtres: { userId: user?.id },
        tri: "date",
        ordre: "desc",
        limite: NOMBRE_RECENTES,
      }),
    enabled: !!user,
  });
  const notifications = data?.data ?? [];

  const ouvrir = async (notification: Notification) => {
    if (!notification.lu) {
      await apiPatch<Notification>("notifications", notification.id, { lu: true }).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    }
    router.push(lienNotification(notification, user) ?? "/notifications");
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={
            nonLues > 0
              ? `Notifications (${nonLues} non lue${nonLues > 1 ? "s" : ""})`
              : "Notifications"
          }
        >
          <Bell className="size-5" />
          {nonLues > 0 && (
            <span className="absolute right-1.5 top-1.5 flex size-2 rounded-full bg-destructive" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-1rem))] p-0">
        <DropdownMenuLabel className="flex items-center justify-between px-3 py-2.5">
          Notifications récentes
          {nonLues > 0 && (
            <span className="text-xs font-normal text-muted-foreground">
              {nonLues} non lue{nonLues > 1 ? "s" : ""}
            </span>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="m-0" />

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Chargement…
          </div>
        ) : notifications.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">
            Aucune notification pour le moment.
          </p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            {notifications.map((notification) => (
              <DropdownMenuItem
                key={notification.id}
                onSelect={() => void ouvrir(notification)}
                className={cn(
                  "cursor-pointer items-start gap-3 rounded-none px-3 py-2.5",
                  !notification.lu && "bg-accent/40"
                )}
              >
                <IconeNotification type={notification.type} />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <span className="truncate">{notification.titre}</span>
                    {!notification.lu && (
                      <span className="size-2 shrink-0 rounded-full bg-destructive" />
                    )}
                  </p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">
                    {notification.message}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatDateTime(notification.date)}
                  </p>
                </div>
              </DropdownMenuItem>
            ))}
          </div>
        )}

        <DropdownMenuSeparator className="m-0" />
        <DropdownMenuItem asChild className="cursor-pointer justify-center rounded-none py-2.5">
          <Link href="/notifications" className="text-sm font-medium text-primary">
            Afficher toutes les notifications
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
