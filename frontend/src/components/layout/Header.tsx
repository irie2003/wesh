import { useState } from "react";
import { Bell, CheckCheck, Menu, RefreshCw, Server } from "lucide-react";
import type { NotificationItem } from "../../types/tender";

interface HeaderProps {
  title: string;
  subtitle: string;
  apiOnline: boolean;
  isRefreshing: boolean;
  notifications: NotificationItem[];
  onRefresh: () => void;
  onMarkAllRead: () => void;
  onOpenMobileMenu: () => void;
}

export function Header({
  title,
  subtitle,
  apiOnline,
  isRefreshing,
  notifications,
  onRefresh,
  onMarkAllRead,
  onOpenMobileMenu,
}: HeaderProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Ouvrir le menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-base font-semibold text-slate-900 sm:text-lg">{title}</h1>
          <p className="hidden text-xs text-slate-500 sm:block">{subtitle}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <div
          className={`hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium md:flex ${
            apiOnline
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-amber-200 bg-amber-50 text-amber-700"
          }`}
        >
          <Server className="h-3.5 w-3.5" />
          <span>{apiOnline ? "Backend connecté" : "Mode interface seule"}</span>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          title="Actualiser les données"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
          <span className="hidden sm:inline">Actualiser</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-semibold text-white">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-lg">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <span className="text-sm font-semibold text-slate-900">Notifications</span>
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>Tout lire</span>
                  </button>
                ) : (
                  <span className="text-xs text-slate-500">{notifications.length} élément(s)</span>
                )}
              </div>
              {notifications.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Aucune notification pour le moment. Les alertes d&apos;échéances et nouvelles
                  candidatures apparaîtront ici.
                </p>
              ) : (
                <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                  {notifications.map((item) => (
                    <li
                      key={item.id}
                      className={`rounded-lg border p-2.5 text-xs ${
                        item.is_read
                          ? "border-slate-100 bg-slate-50 text-slate-600"
                          : "border-indigo-100 bg-indigo-50/50 text-slate-900"
                      }`}
                    >
                      <p className="font-medium">{item.title}</p>
                      <p className="mt-0.5 text-slate-600">{item.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
