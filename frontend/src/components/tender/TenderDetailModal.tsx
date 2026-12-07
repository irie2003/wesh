import { useEffect, useState, type ReactNode } from "react";
import { Check, Copy, ExternalLink, X } from "lucide-react";
import type { TenderItem } from "../../types/tender";

interface TenderDetailModalProps {
  tender: TenderItem;
  onClose: () => void;
}

const STATUS_LABELS: Record<string, string> = {
  detected: "Détecté",
  analyzed: "Analysé IA",
  qualified: "Qualifié",
  archived: "Archivé",
};

function formatDate(value: string | null): string {
  if (!value) return "Non précisée";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-800">{value || "—"}</dd>
    </div>
  );
}

export function TenderDetailModal({ tender, onClose }: TenderDetailModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const copyReference = async () => {
    const reference = tender.reference ?? String(tender.id);
    try {
      await navigator.clipboard.writeText(reference);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Le presse-papiers peut être indisponible : on ignore silencieusement.
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Détail de l'appel d'offres"
      onClick={onClose}
    >
      <div
        className="my-8 w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-5">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-indigo-600">
              Appel d&apos;offres {tender.reference ? `· ${tender.reference}` : ""}
            </p>
            <h3 className="mt-1 text-base font-semibold leading-snug text-slate-900">
              {tender.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DetailRow label="Organisation émettrice" value={tender.organization} />
            <DetailRow label="Secteur" value={tender.sector} />
            <DetailRow
              label="Localisation"
              value={[tender.city, tender.country].filter(Boolean).join(" · ")}
            />
            <DetailRow label="Statut" value={STATUS_LABELS[tender.status] ?? tender.status} />
            <DetailRow label="Date de publication" value={formatDate(tender.published_at)} />
            <DetailRow label="Date limite de dépôt" value={formatDate(tender.deadline_at)} />
            <DetailRow label="Budget estimé" value={tender.estimated_budget} />
            <DetailRow label="Source" value={tender.source_name} />
          </dl>

          {tender.description && (
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                Objet / description publiée
              </p>
              <p className="mt-1 whitespace-pre-line rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm leading-relaxed text-slate-700">
                {tender.description}
              </p>
            </div>
          )}

          {tender.match_score != null && tender.match_score > 0 && (
            <div className="rounded-lg border border-emerald-100 bg-emerald-50/60 p-3">
              <p className="text-xs font-semibold text-emerald-800">
                Correspondance avec votre profil : {tender.match_score}%
              </p>
              {tender.match_reasons && tender.match_reasons.length > 0 && (
                <p className="mt-1 text-xs text-emerald-700">
                  {tender.match_reasons.join(" · ")}
                </p>
              )}
            </div>
          )}

          <p className="rounded-lg border border-amber-100 bg-amber-50/70 p-3 text-[11px] leading-relaxed text-amber-800">
            Le portail DGMP ne publie pas de page individuelle par avis. Toutes les informations
            publiées sont affichées ci-dessus. Le bouton « Ouvrir sur le portail DGMP » copie la
            référence et ouvre la liste officielle : collez la référence dans le champ de recherche
            du portail pour retrouver l&apos;avis.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-4">
          <button
            type="button"
            onClick={() => void copyReference()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            {copied ? "Référence copiée" : "Copier la référence"}
          </button>

          <div className="flex items-center gap-2">
            {tender.source_url && (
              <a
                href={tender.source_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => void copyReference()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                title="Copie la référence puis ouvre le portail officiel DGMP"
              >
                <ExternalLink className="h-4 w-4" />
                Ouvrir sur le portail DGMP
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Fermer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
