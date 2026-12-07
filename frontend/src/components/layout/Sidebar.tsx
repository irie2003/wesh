import {
  Bot,
  Briefcase,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Search,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { PageId } from "../../types/tender";

interface NavItem {
  id: PageId;
  label: string;
  icon: LucideIcon;
  section: "principal" | "outils" | "systeme";
}

export const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, section: "principal" },
  { id: "tenders", label: "Appels d'offres", icon: FileText, section: "principal" },
  { id: "search", label: "Recherche", icon: Search, section: "principal" },
  { id: "analysis", label: "Analyse IA", icon: Sparkles, section: "outils" },
  { id: "applications", label: "Candidatures", icon: Briefcase, section: "outils" },
  { id: "documents", label: "Documents", icon: FolderOpen, section: "outils" },
  { id: "assistant", label: "Assistant IA", icon: Bot, section: "outils" },
  { id: "settings", label: "Paramètres", icon: Settings, section: "systeme" },
];

interface SidebarProps {
  activePage: PageId;
  onSelectPage: (page: PageId) => void;
  apiOnline: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activePage,
  onSelectPage,
  apiOnline,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const renderSection = (title: string, section: NavItem["section"]) => {
    const items = NAV_ITEMS.filter((item) => item.section === section);
    return (
      <div className="mb-5">
        <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {title}
        </p>
        <div className="space-y-1">
          {items.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectPage(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? "text-white" : "text-slate-400"}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-sm font-bold tracking-tight text-slate-900">
              TENDER AI
            </span>
            <span className="block text-[11px] font-medium text-slate-500">
              Veille IT · Côte d&apos;Ivoire
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 lg:hidden"
          aria-label="Fermer le menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5">
        {renderSection("Veille & Marchés", "principal")}
        {renderSection("IA & Soumissions", "outils")}
        {renderSection("Configuration", "systeme")}
      </nav>

      <div className="border-t border-slate-200 p-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700">API FastAPI</span>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                apiOnline ? "text-emerald-700" : "text-amber-700"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  apiOnline ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              {apiOnline ? "Connectée" : "Non connectée"}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {apiOnline
              ? "Connexion active avec le serveur backend."
              : "Lancez le backend FastAPI ou Docker Compose pour activer les données."}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-50 w-64 max-w-[80vw]">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
