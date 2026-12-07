import { CalendarDays, Eye } from "lucide-react";
import type { TenderItem } from "../../types/tender";

const DAYS_OF_WEEK = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

interface DeadlineCalendarProps {
  deadlines: TenderItem[];
  onSelect?: (tender: TenderItem) => void;
}

export function DeadlineCalendar({ deadlines, onSelect }: DeadlineCalendarProps) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const today = now.getDate();

  const monthLabel = new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
  }).format(now);

  const deadlineDays = new Set<number>();
  for (const tender of deadlines) {
    if (!tender.deadline_at) continue;
    const d = new Date(tender.deadline_at);
    if (d.getFullYear() === year && d.getMonth() === month) {
      deadlineDays.add(d.getDate());
    }
  }

  const firstDayOfMonth = new Date(year, month, 1);
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: Array<number | null> = [
    ...Array.from({ length: startOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Calendrier des échéances</h3>
          <p className="text-xs capitalize text-slate-500">{monthLabel}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-500">
          <CalendarDays className="h-4 w-4" />
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-400">
        {DAYS_OF_WEEK.map((day) => (
          <div key={day} className="py-1">
            {day}
          </div>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1 text-center text-xs">
        {cells.map((day, index) => {
          if (day === null) {
            return <div key={`empty-${index}`} className="h-8" />;
          }
          const isToday = day === today;
          const hasDeadline = deadlineDays.has(day);
          return (
            <div
              key={day}
              className={`relative flex h-8 items-center justify-center rounded-lg font-medium ${
                isToday
                  ? "bg-indigo-600 text-white shadow-xs"
                  : hasDeadline
                    ? "bg-amber-50 text-amber-800 ring-1 ring-amber-300"
                    : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {day}
              {hasDeadline && !isToday && (
                <span className="absolute bottom-1 h-1 w-1 rounded-full bg-amber-600" />
              )}
            </div>
          );
        })}
      </div>

      {deadlines.length === 0 ? (
        <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs text-slate-500">
          Aucune échéance enregistrée pour les prochains jours. Ajoutez un appel d&apos;offres avec
          une date limite pour le suivre ici.
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {deadlines.slice(0, 4).map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900">
                  {onSelect ? (
                    <button
                      type="button"
                      onClick={() => onSelect(item)}
                      className="inline-flex items-center gap-1 text-left hover:text-indigo-700 hover:underline"
                      title="Voir le détail complet de l'appel d'offres"
                    >
                      {item.title}
                      <Eye className="h-3 w-3 shrink-0" />
                    </button>
                  ) : (
                    item.title
                  )}
                </p>
                <p className="truncate text-[11px] text-slate-500">{item.organization}</p>
              </div>
              <span className="shrink-0 rounded bg-amber-100 px-2 py-0.5 font-medium text-amber-800">
                {item.deadline_at
                  ? new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short" }).format(
                      new Date(item.deadline_at)
                    )
                  : "—"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
