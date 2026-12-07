import { useEffect, useState, type FormEvent } from "react";
import { Eye, FileText, Filter, Loader2, Plus, Search, Trash2, X } from "lucide-react";
import { EmptyStateCard } from "../components/ui/EmptyStateCard";
import { TenderDetailModal } from "../components/tender/TenderDetailModal";
import { apiClient } from "../services/api";
import type { TenderItem, TenderStatus } from "../types/tender";

interface TendersPageProps {
  tenders: TenderItem[];
  apiOnline: boolean;
  dbReady: boolean;
  onDataChanged: () => Promise<void>;
}

const IT_SECTORS = [
  "Cloud & Infra",
  "Cybersécurité",
  "Dev / ERP",
  "Réseaux & Télécoms",
  "Data & IA",
  "Support & Infogérance",
];

const STATUS_LABELS: Record<TenderStatus, string> = {
  detected: "Détecté",
  analyzed: "Analysé IA",
  qualified: "Qualifié",
  archived: "Archivé",
};

const DOMAIN_SUGGESTIONS: { label: string; query: string }[] = [
  { label: "Informatique", query: "informatique" },
  { label: "Cybersécurité", query: "cybersécurité" },
  { label: "Réseaux & Télécoms", query: "réseau" },
  { label: "Cloud & Infra", query: "cloud" },
  { label: "Data & IA", query: "data" },
  { label: "ERP / Logiciel", query: "erp" },
  { label: "Support & Infogérance", query: "support" },
];

export function TendersPage({ tenders, apiOnline, dbReady, onDataChanged }: TendersPageProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [detailTender, setDetailTender] = useState<TenderItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Résultats de la recherche serveur (insensible aux accents, multi-champs)
  const [results, setResults] = useState<TenderItem[]>(tenders);
  const [total, setTotal] = useState<number>(tenders.length);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [reference, setReference] = useState("");
  const [title, setTitle] = useState("");
  const [organization, setOrganization] = useState("");
  const [sector, setSector] = useState(IT_SECTORS[0]);
  const [city, setCity] = useState("Abidjan");
  const [estimatedBudget, setEstimatedBudget] = useState("");
  const [deadlineDate, setDeadlineDate] = useState("");
  const [description, setDescription] = useState("");

  const canMutate = apiOnline && dbReady;
  const hasActiveFilter = query.trim().length > 0 || statusFilter !== "all";

  useEffect(() => {
    const q = query.trim();
    const status = statusFilter === "all" ? undefined : (statusFilter as TenderStatus);

    // Sans filtre, on affiche la liste déjà chargée (pas d'appel réseau inutile).
    if (!q && !status) {
      setResults(tenders);
      setTotal(tenders.length);
      setSearching(false);
      setSearchError(null);
      return;
    }

    if (!apiOnline) {
      setResults(tenders);
      setTotal(tenders.length);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const res = await apiClient.getTenders({ q: q || undefined, status, limit: 200 });
      if (cancelled) return;
      if (res.ok && res.data) {
        setResults(res.data.items);
        setTotal(res.data.total);
        setSearchError(null);
      } else {
        setSearchError(res.error ?? "Recherche impossible.");
      }
      setSearching(false);
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, statusFilter, tenders, apiOnline]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    const res = await apiClient.createTender({
      reference: reference.trim() || null,
      title: title.trim(),
      organization: organization.trim(),
      sector,
      country: "Côte d'Ivoire",
      city: city.trim() || null,
      estimated_budget: estimatedBudget.trim() || null,
      deadline_at: deadlineDate ? new Date(`${deadlineDate}T17:00:00Z`).toISOString() : null,
      description: description.trim() || null,
    });

    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error ?? "Impossible d'enregistrer l'appel d'offres.");
      return;
    }

    setReference("");
    setTitle("");
    setOrganization("");
    setEstimatedBudget("");
    setDeadlineDate("");
    setDescription("");
    setModalOpen(false);
    await onDataChanged();
  };

  const handleStatusChange = async (id: number, status: TenderStatus) => {
    const res = await apiClient.updateTenderStatus(id, status);
    if (!res.ok) {
      setErrorMsg(res.error ?? "Échec de la mise à jour du statut.");
      return;
    }
    await onDataChanged();
  };

  const handleDelete = async (id: number) => {
    const res = await apiClient.deleteTender(id);
    if (!res.ok) {
      setErrorMsg(res.error ?? "Échec de la suppression.");
      return;
    }
    await onDataChanged();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un domaine, un intitulé, une organisation… (ex. cybersécurité, réseau)"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              {searching && (
                <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-indigo-500" />
              )}
            </div>

            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-slate-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
              >
                <option value="all">Tous les statuts</option>
                <option value="detected">Détecté</option>
                <option value="analyzed">Analysé IA</option>
                <option value="qualified">Qualifié</option>
                <option value="archived">Archivé</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={!canMutate}
            onClick={() => {
              setErrorMsg(null);
              setModalOpen(true);
            }}
            title={
              canMutate
                ? "Enregistrer un nouvel appel d'offres dans PostgreSQL"
                : "Connectez FastAPI et PostgreSQL pour ajouter un appel d'offres"
            }
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              canMutate
                ? "bg-indigo-600 text-white hover:bg-indigo-700"
                : "cursor-not-allowed bg-slate-200 text-slate-500"
            }`}
          >
            <Plus className="h-4 w-4" />
            <span>Nouvel appel d&apos;offres</span>
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <span className="text-xs font-medium text-slate-500">Recherches rapides :</span>
          {DOMAIN_SUGGESTIONS.map((suggestion) => {
            const active = query.trim().toLowerCase() === suggestion.query.toLowerCase();
            return (
              <button
                key={suggestion.query}
                type="button"
                onClick={() => setQuery(active ? "" : suggestion.query)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-200 hover:text-indigo-600"
                }`}
              >
                {suggestion.label}
              </button>
            );
          })}
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setStatusFilter("all");
              }}
              className="ml-auto inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" /> Réinitialiser
            </button>
          )}
        </div>

        <p className="mt-2 text-[11px] text-slate-400">
          Recherche insensible aux accents sur le titre, l&apos;organisme, la description, le
          secteur, la ville et le pays. Périmètre&nbsp;: IT privé en Côte d&apos;Ivoire.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {errorMsg}
        </div>
      )}

      {searchError && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-700">
          {searchError}
        </div>
      )}

      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            {hasActiveFilter
              ? `Résultats de recherche (${total})`
              : `Répertoire des appels d'offres (${total})`}
          </h2>
          <span className="text-xs text-slate-500">
            {hasActiveFilter
              ? `pour « ${query.trim() || "filtre actif"} » · IT privé · Côte d'Ivoire`
              : "Périmètre : Privé · IT · Côte d'Ivoire"}
          </span>
        </div>

        {results.length === 0 ? (
          hasActiveFilter ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-8 text-center">
              <Search className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                Aucun appel d&apos;offres ne correspond à votre recherche
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Essayez un autre mot-clé (ex. « cybersécurité », « réseau », « cloud ») ou
                réinitialisez les filtres.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setStatusFilter("all");
                }}
                className="mt-3 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" /> Réinitialiser la recherche
              </button>
            </div>
          ) : (
            <EmptyStateCard
              icon={FileText}
              title="Aucun appel d'offres disponible"
              description={
                canMutate
                  ? "La table PostgreSQL `tenders` est vide. Cliquez sur « Nouvel appel d'offres » pour enregistrer un premier marché."
                  : "Connectez le backend FastAPI et PostgreSQL pour enregistrer et consulter vos appels d'offres."
              }
              endpoint="GET / POST /api/v1/tenders"
              moduleState={!apiOnline ? "offline" : dbReady ? "ready" : "unconfigured"}
              badgeLabel={
                !apiOnline ? "Backend hors ligne" : dbReady ? "CRUD PostgreSQL prêt" : "DB non prête"
              }
            />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-3 pr-4 font-medium">Référence</th>
                  <th className="py-3 pr-4 font-medium">Intitulé</th>
                  <th className="py-3 pr-4 font-medium">Organisation</th>
                  <th className="py-3 pr-4 font-medium">Secteur</th>
                  <th className="py-3 pr-4 font-medium">Échéance</th>
                  <th className="py-3 pr-4 font-medium">Match</th>
                  <th className="py-3 pr-4 font-medium">Statut</th>
                  <th className="py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500">
                      {item.reference ?? `#${item.id}`}
                    </td>
                    <td className="py-3 pr-4">
                      <button
                        type="button"
                        onClick={() => setDetailTender(item)}
                        className="group text-left"
                        title="Voir le détail complet de l'appel d'offres"
                      >
                        <p className="font-medium text-slate-900 group-hover:text-indigo-600 group-hover:underline">
                          {item.title}
                        </p>
                      </button>
                      {item.city && <p className="text-xs text-slate-500">{item.city}</p>}
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailTender(item)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
                        >
                          <Eye className="h-3 w-3" />
                          Voir le détail
                        </button>
                        {item.source_url && (
                          <a
                            href={item.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 hover:underline"
                            title={
                              item.source_name
                                ? `Ouvrir la source officielle ${item.source_name}`
                                : "Ouvrir la source originale de l'appel d'offres"
                            }
                          >
                            Source officielle
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{item.organization}</td>
                    <td className="py-3 pr-4 text-xs text-slate-600">{item.sector}</td>
                    <td className="py-3 pr-4 text-slate-500">
                      {item.deadline_at
                        ? new Intl.DateTimeFormat("fr-FR").format(new Date(item.deadline_at))
                        : "—"}
                    </td>
                    <td className="py-3 pr-4">
                      {item.match_score != null ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            item.match_score >= 70
                              ? "bg-emerald-100 text-emerald-800"
                              : item.match_score >= 40
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-100 text-slate-600"
                          }`}
                          title={(item.match_reasons ?? []).join(" · ")}
                        >
                          {item.match_score}%
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <select
                        value={item.status}
                        disabled={!canMutate}
                        onChange={(e) =>
                          void handleStatusChange(item.id, e.target.value as TenderStatus)
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
                      >
                        {Object.entries(STATUS_LABELS).map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailTender(item)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                          title="Voir le détail"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={!canMutate}
                          onClick={() => void handleDelete(item.id)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Supprimer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detailTender && (
        <TenderDetailModal tender={detailTender} onClose={() => setDetailTender(null)} />
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Enregistrer un appel d&apos;offres
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Référence (optionnel)
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Ex. AO-2026-001"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Secteur IT *
                  </label>
                  <select
                    value={sector}
                    onChange={(e) => setSector(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    {IT_SECTORS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Intitulé du marché *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Organisation émettrice *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Ville</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Date limite de dépôt
                  </label>
                  <input
                    type="date"
                    value={deadlineDate}
                    onChange={(e) => setDeadlineDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Budget estimé
                  </label>
                  <input
                    type="text"
                    value={estimatedBudget}
                    onChange={(e) => setEstimatedBudget(e.target.value)}
                    placeholder="Ex. 45 000 000 FCFA"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Description / Notes
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {submitting ? "Enregistrement..." : "Enregistrer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
