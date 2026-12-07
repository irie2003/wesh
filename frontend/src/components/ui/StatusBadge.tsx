import type { ModuleState } from "../../types/tender";

interface StatusBadgeProps {
  state: ModuleState | "offline";
  label?: string;
}

const STYLES: Record<ModuleState | "offline", string> = {
  ready: "bg-emerald-50 text-emerald-700 border-emerald-200",
  unconfigured: "bg-amber-50 text-amber-700 border-amber-200",
  planned: "bg-slate-100 text-slate-600 border-slate-200",
  offline: "bg-rose-50 text-rose-700 border-rose-200",
};

const DEFAULT_LABELS: Record<ModuleState | "offline", string> = {
  ready: "Opérationnel",
  unconfigured: "À configurer",
  planned: "Planifié",
  offline: "Hors ligne",
};

export function StatusBadge({ state, label }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${STYLES[state]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          state === "ready"
            ? "bg-emerald-500"
            : state === "unconfigured"
              ? "bg-amber-500"
              : state === "offline"
                ? "bg-rose-500"
                : "bg-slate-400"
        }`}
      />
      {label ?? DEFAULT_LABELS[state]}
    </span>
  );
}
