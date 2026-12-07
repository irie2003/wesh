import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MonthlyStatPoint, SectorStatPoint } from "../../types/tender";

const FALLBACK_MONTHLY_SERIES: MonthlyStatPoint[] = [
  { month: "Juil", detected: 0, analyzed: 0 },
  { month: "Août", detected: 0, analyzed: 0 },
  { month: "Sept", detected: 0, analyzed: 0 },
  { month: "Oct", detected: 0, analyzed: 0 },
  { month: "Nov", detected: 0, analyzed: 0 },
  { month: "Déc", detected: 0, analyzed: 0 },
];

const FALLBACK_SECTOR_SERIES: SectorStatPoint[] = [
  { category: "Cloud & Infra", count: 0 },
  { category: "Cybersécurité", count: 0 },
  { category: "Dev / ERP", count: 0 },
  { category: "Réseaux", count: 0 },
  { category: "Data / IA", count: 0 },
];

interface AnalyticsChartsProps {
  monthlySeries?: MonthlyStatPoint[];
  sectorSeries?: SectorStatPoint[];
  hasLiveData: boolean;
}

export function AnalyticsCharts({
  monthlySeries,
  sectorSeries,
  hasLiveData,
}: AnalyticsChartsProps) {
  const monthlyData =
    monthlySeries && monthlySeries.length > 0 ? monthlySeries : FALLBACK_MONTHLY_SERIES;
  const sectorData =
    sectorSeries && sectorSeries.length > 0 ? sectorSeries : FALLBACK_SECTOR_SERIES;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Activité de veille &amp; analyses IA
            </h3>
            <p className="text-xs text-slate-500">
              Volume mensuel des appels d&apos;offres détectés et analysés
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            {hasLiveData ? "Données PostgreSQL" : "En attente de données"}
          </span>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monthlyData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="detectedGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748b" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} />
              <Tooltip />
              <Area
                type="monotone"
                dataKey="detected"
                name="Détectés"
                stroke="#4f46e5"
                fill="url(#detectedGradient)"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="analyzed"
                name="Analysés IA"
                stroke="#10b981"
                fill="transparent"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Répartition par domaine IT (Côte d&apos;Ivoire)
            </h3>
            <p className="text-xs text-slate-500">
              Segmentation des opportunités privées par spécialité technique
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            {hasLiveData ? "Données PostgreSQL" : "En attente de données"}
          </span>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={sectorData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="category" tick={{ fontSize: 11, fill: "#64748b" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} />
              <Tooltip />
              <Bar dataKey="count" name="Opportunités" fill="#4f46e5" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
