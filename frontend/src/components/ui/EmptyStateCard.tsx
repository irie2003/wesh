import type { LucideIcon } from "lucide-react";
import { StatusBadge } from "./StatusBadge";
import type { ModuleState } from "../../types/tender";

interface EmptyStateCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  endpoint?: string;
  moduleState?: ModuleState | "offline";
  badgeLabel?: string;
}

export function EmptyStateCard({
  icon: Icon,
  title,
  description,
  endpoint,
  moduleState = "planned",
  badgeLabel,
}: EmptyStateCardProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/80 px-6 py-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
        <Icon className="h-6 w-6" />
      </div>
      <div className="mt-3">
        <StatusBadge state={moduleState} label={badgeLabel} />
      </div>
      <h3 className="mt-3 text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1.5 max-w-lg text-sm text-slate-600">{description}</p>
      {endpoint && (
        <code className="mt-4 rounded-md border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600">
          Contrat API prévu : {endpoint}
        </code>
      )}
    </div>
  );
}
