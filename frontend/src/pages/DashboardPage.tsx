import {
  AlertCircle,
  Briefcase,
  Clock,
  ExternalLink,
  Eye,
  FileSearch,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useState } from "react";
import { AnalyticsCharts } from "../components/dashboard/AnalyticsCharts";
import { DeadlineCalendar } from "../components/dashboard/DeadlineCalendar";
import { TenderDetailModal } from "../components/tender/TenderDetailModal";
import { EmptyStateCard } from "../components/ui/EmptyStateCard";
import { StatCard } from "../components/ui/StatCard";
import type {
  DashboardAnalytics,
  DashboardSummary,
  HealthResponse,
  PageId,
  TenderItem,
} from "../types/tender";

interface DashboardPageProps {
  summary: DashboardSummary | null;
  analytics: DashboardAnalytics | null;
  health: HealthResponse | null;
  apiOnline: boolean;
  onNavigate: (page: PageId) => void;
}

const STATUS_LABELS: Record<string, string> = {
  detected: "Détecté",
  analyzed: "Analysé IA",
  qualified: "Qualifié",
  archived: "Archivé",
};

export function DashboardPage({
  summary,
  analytics,
  health,
  apiOnline,
  onNavigate,
}: DashboardPageProps) {
  const totalTenders = summary?.total_tenders ?? 0;
  const analyzedTenders = summary?.analyzed_tenders ?? 0;
  const activeApplications = summary?.active_applications ?? 0;
  const upcomingDeadlines = summary?.upcoming_deadlines ?? 0;
  const recentTenders = analytics?.recent_tenders ?? [];
  const recommendedTenders = analytics?.recommended_tenders ?? [];
  const deadlineList = analytics?.upcoming_deadlines ?? [];
  const dbReady = Boolean(apiOnline && health?.database_connected);
  const [detailTender, setDetailTender] = useState<TenderItem | null>(null);

  return (
    <div className="space-y-6">
      {!apiOnline && (
        <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/90 p-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Backend API non connecté</p>
              <p className="text-xs text-amber-800">
                L&apos;interface est en mode autonome. Aucune donnée fictive n&apos;est affichée :
                démarrez FastAPI ou <code className="font-mono">docker compose up</code> pour
                charger vos données PostgreSQL.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("settings")}
            className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
          >
            Voir l&apos;état système
          </button>
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Appels d'offres suivis"
          value={totalTenders}
          subtitle={dbReady ? "Total enregistré en PostgreSQL" : "En attente du backend"}
          icon={FileSearch}
          accent="indigo"
        />
        <StatCard
          title="Analysés par IA"
          value={analyzedTenders}
          subtitle={
            health?.llm_configured
              ? `Moteur ${health?.llm_model ?? "Qwen3-8B"} configuré`
              : "Clé LLM à configurer (Phase 3)"
          }
          icon={Sparkles}
          accent="emerald"
        />
        <StatCard
          title="Candidatures actives"
          value={activeApplications}
          subtitle="Brouillons & dossiers en préparation"
          icon={Briefcase}
          accent="sky"
        />
        <StatCard
          title="Échéances à venir"
          value={upcomingDeadlines}
          subtitle="Dates limites actives"
          icon={Clock}
          accent="amber"
        />
      </section>

      <AnalyticsCharts
        monthlySeries={analytics?.monthly_series}
        sectorSeries={analytics?.sector_series}
        hasLiveData={Boolean(dbReady && totalTenders > 0)}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Appels d&apos;offres récents</h2>
                <p className="text-xs text-slate-500">
                  Derniers marchés IT privés enregistrés en Côte d&apos;Ivoire
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("tenders")}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                Gérer les appels d&apos;offres →
              </button>
            </div>

            {recentTenders.length === 0 ? (
              <EmptyStateCard
                icon={FileSearch}
                title="Aucun appel d'offres en base de données"
                description="Créez votre premier appel d'offres depuis l'onglet « Appels d'offres » une fois PostgreSQL connecté pour alimenter ce tableau."
                endpoint="GET /api/v1/tenders"
                moduleState={!apiOnline ? "offline" : dbReady ? "ready" : "unconfigured"}
                badgeLabel={
                  !apiOnline
                    ? "Backend hors ligne"
                    : dbReady
                      ? "Base prête · 0 enregistrement"
                      : "PostgreSQL non connecté"
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-2.5 pr-4 font-medium">Intitulé</th>
                      <th className="py-2.5 pr-4 font-medium">Organisation</th>
                      <th className="py-2.5 pr-4 font-medium">Échéance</th>
                      <th className="py-2.5 font-medium">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentTenders.map((tender) => (
                      <tr key={tender.id} className="hover:bg-slate-50">
                        <td className="py-3 pr-4 font-medium text-slate-900">
                          <button
                            type="button"
                            onClick={() => setDetailTender(tender)}
                            className="group text-left"
                            title="Voir le détail complet de l'appel d'offres"
                          >
                            <span className="group-hover:text-indigo-600 group-hover:underline">
                              {tender.title}
                            </span>
                          </button>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setDetailTender(tender)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
                            >
                              <Eye className="h-3 w-3" />
                              Voir le détail
                            </button>
                            {tender.source_url && (
                              <a
                                href={tender.source_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 hover:underline"
                              >
                                <ExternalLink className="h-3 w-3" />
                                Source officielle
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-slate-600">{tender.organization}</td>
                        <td className="py-3 pr-4 text-slate-500">
                          {tender.deadline_at
                            ? new Intl.DateTimeFormat("fr-FR").format(new Date(tender.deadline_at))
                            : "—"}
                        </td>
                        <td className="py-3">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                            {STATUS_LABELS[tender.status] ?? tender.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Opportunités recommandées (profil + IA)
                </h2>
                <p className="text-xs text-slate-500">
                  {summary?.matched_tenders_count
                    ? `${summary.matched_tenders_count} opportunité(s) alignée(s) avec votre profil`
                    : "Classement selon le matching profil, puis le scoring IA si disponible"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("settings")}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                Configurer le profil →
              </button>
            </div>

            {recommendedTenders.length === 0 ? (
              <EmptyStateCard
                icon={TrendingUp}
                title="Aucune opportunité encore scorée"
                description="Renseignez le profil entreprise dans Paramètres, collectez des sources, ou lancez une analyse IA pour alimenter ce classement."
                endpoint="PUT /api/v1/settings/profile"
                moduleState={!apiOnline ? "offline" : dbReady ? "ready" : "unconfigured"}
                badgeLabel={
                  !apiOnline
                    ? "Backend hors ligne"
                    : dbReady
                      ? "Matching profil prêt · 0 score"
                      : "PostgreSQL non connecté"
                }
              />
            ) : (
              <div className="space-y-3">
                {recommendedTenders.map((tender) => (
                  <div
                    key={tender.id}
                    className="flex flex-col gap-2 rounded-lg border border-slate-100 bg-slate-50/80 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setDetailTender(tender)}
                        className="group block text-left"
                        title="Voir le détail complet de l'appel d'offres"
                      >
                        <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-indigo-600 group-hover:underline">
                          {tender.title}
                        </p>
                      </button>
                      <p className="text-xs text-slate-500">
                        {tender.organization} · {tender.sector}
                        {tender.match_reasons?.[0] ? ` · ${tender.match_reasons[0]}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                        Score {Math.round(tender.match_score ?? tender.relevance_score ?? 0)}/100
                      </span>
                      <button
                        type="button"
                        onClick={() => setDetailTender(tender)}
                        className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                      >
                        <Eye className="h-3 w-3" />
                        Détails
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <DeadlineCalendar
            deadlines={deadlineList}
            onSelect={(tender) => setDetailTender(tender)}
          />
        </div>
      </div>

      {detailTender && (
        <TenderDetailModal tender={detailTender} onClose={() => setDetailTender(null)} />
      )}
    </div>
  );
}
