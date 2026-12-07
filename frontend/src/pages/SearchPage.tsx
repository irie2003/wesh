import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  Bell,
  CheckCircle2,
  Code2,
  Globe,
  Loader2,
  Plus,
  Play,
  Rss,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { apiClient } from "../services/api";
import type {
  CollectorRunResponse,
  CollectorSource,
  CollectorSourcePayload,
  CollectorSourceType,
  DeadlineScanResponse,
} from "../types/tender";

interface SearchPageProps {
  apiOnline: boolean;
  dbReady: boolean;
  onDataChanged: () => Promise<void> | void;
}

const EMPTY_FORM = {
  name: "",
  url: "",
  source_type: "html" as CollectorSourceType,
  item_selector: "",
  title_selector: "",
  link_selector: "",
  reference_selector: "",
  organization_selector: "",
  published_selector: "",
  deadline_selector: "",
  default_sector: "IT & Solutions Numériques",
  default_city: "",
  filter_keywords: "",
};

type FormState = typeof EMPTY_FORM;

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none";
const labelClass = "mb-1.5 block text-xs font-medium text-slate-700";

function runStatusBadge(status: string | null) {
  switch (status) {
    case "success":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "partial":
      return "border-amber-200 bg-amber-50 text-amber-700";
    case "error":
      return "border-rose-200 bg-rose-50 text-rose-700";
    default:
      return "border-slate-200 bg-slate-50 text-slate-600";
  }
}

export function SearchPage({ apiOnline, dbReady, onDataChanged }: SearchPageProps) {
  const [sources, setSources] = useState<CollectorSource[]>([]);
  const [playwrightInstalled, setPlaywrightInstalled] = useState(false);
  const [browserInstalled, setBrowserInstalled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [runningAll, setRunningAll] = useState(false);
  const [runResult, setRunResult] = useState<CollectorRunResponse | null>(null);

  const [horizonDays, setHorizonDays] = useState(7);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<DeadlineScanResponse | null>(null);

  const loadSources = useCallback(async () => {
    if (!apiOnline) {
      setSources([]);
      return;
    }
    setLoading(true);
    const res = await apiClient.getCollectorSources();
    if (res.ok && res.data) {
      setSources(res.data.items);
      setPlaywrightInstalled(res.data.playwright_installed);
      setBrowserInstalled(res.data.browser_installed);
      setError(
        res.data.status === "database_unavailable"
          ? res.data.message ?? "Base de données indisponible."
          : null
      );
    } else {
      setError(res.error ?? "Impossible de charger les sources de collecte.");
    }
    setLoading(false);
  }, [apiOnline]);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  const updateForm = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!dbReady) return;

    setSaving(true);
    setError(null);

    const payload: CollectorSourcePayload = {
      name: form.name.trim(),
      url: form.url.trim(),
      source_type: form.source_type,
      item_selector: form.item_selector.trim() || null,
      title_selector: form.title_selector.trim() || null,
      link_selector: form.link_selector.trim() || null,
      reference_selector: form.reference_selector.trim() || null,
      organization_selector: form.organization_selector.trim() || null,
      published_selector: form.published_selector.trim() || null,
      deadline_selector: form.deadline_selector.trim() || null,
      default_sector: form.default_sector.trim() || "IT & Solutions Numériques",
      default_city: form.default_city.trim() || null,
      filter_keywords: form.filter_keywords.trim() || null,
      active: true,
    };

    const res = await apiClient.createCollectorSource(payload);
    if (res.ok) {
      setForm(EMPTY_FORM);
      setShowForm(false);
      await loadSources();
    } else {
      setError(res.error ?? "Création de la source impossible.");
    }
    setSaving(false);
  };

  const handleToggle = async (source: CollectorSource) => {
    setBusyId(source.id);
    setError(null);
    const res = await apiClient.updateCollectorSource(source.id, { active: !source.active });
    if (!res.ok) setError(res.error ?? "Mise à jour impossible.");
    await loadSources();
    setBusyId(null);
  };

  const handleDelete = async (source: CollectorSource) => {
    if (!window.confirm(`Supprimer la source « ${source.name} » ?`)) return;
    setBusyId(source.id);
    setError(null);
    const res = await apiClient.deleteCollectorSource(source.id);
    if (!res.ok) setError(res.error ?? "Suppression impossible.");
    await loadSources();
    setBusyId(null);
  };

  const handleRun = async (sourceId?: number) => {
    if (sourceId) setBusyId(sourceId);
    else setRunningAll(true);
    setError(null);
    setRunResult(null);

    const res = await apiClient.runCollector(
      sourceId ? { source_ids: [sourceId] } : undefined
    );
    if (res.ok && res.data) {
      setRunResult(res.data);
      await loadSources();
      await onDataChanged();
    } else {
      setError(res.error ?? "La collecte a échoué.");
    }

    if (sourceId) setBusyId(null);
    else setRunningAll(false);
  };

  const handleScan = async () => {
    setScanning(true);
    setError(null);
    setScanResult(null);
    const res = await apiClient.scanDeadlines(horizonDays);
    if (res.ok && res.data) {
      setScanResult(res.data);
      await onDataChanged();
    } else {
      setError(res.error ?? "Le scan des échéances a échoué.");
    }
    setScanning(false);
  };

  const activeCount = sources.filter((source) => source.active).length;
  const disabled = !apiOnline || !dbReady;

  return (
    <div className="space-y-6">
      {!apiOnline && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            Le backend est hors ligne : la gestion des sources et le lancement des collectes
            sont désactivés.
          </p>
        </div>
      )}

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <p>{error}</p>
          <button type="button" onClick={() => setError(null)} aria-label="Fermer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Sources de collecte automatisée
            </h2>
            <p className="mt-1 max-w-2xl text-xs text-slate-500">
              Configurez les portails HTML (Playwright) ou flux RSS ciblant les appels d&apos;offres
              IT. La veille tourne aussi en arrière-plan (toutes les 3 h par défaut). Chaque
              collecte dédoublonne les opportunités, calcule le matching profil et crée une
              notification pour les nouvelles détections.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                browserInstalled
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-amber-200 bg-amber-50 text-amber-700"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              {browserInstalled
                ? "Chromium prêt"
                : playwrightInstalled
                  ? "Chromium non installé"
                  : "Playwright absent"}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600">
              {activeCount} source(s) active(s)
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setShowForm((prev) => !prev)}
            disabled={disabled}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {showForm ? "Fermer le formulaire" : "Ajouter une source"}
          </button>
          <button
            type="button"
            onClick={() => void handleRun()}
            disabled={disabled || runningAll || activeCount === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {runningAll ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            Lancer la collecte
          </button>
          <button
            type="button"
            onClick={() => void loadSources()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Rss className="h-4 w-4" />
            )}
            Recharger
          </button>
        </div>

        {showForm && (
          <form onSubmit={(event) => void handleCreate(event)} className="mt-5 space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="source-name">
                  Nom de la source
                </label>
                <input
                  id="source-name"
                  required
                  minLength={2}
                  value={form.name}
                  onChange={(event) => updateForm("name", event.target.value)}
                  placeholder="Ex. Portail marchés IT CI"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="source-url">
                  URL de la page ou du flux
                </label>
                <input
                  id="source-url"
                  required
                  type="url"
                  value={form.url}
                  onChange={(event) => updateForm("url", event.target.value)}
                  placeholder="https://exemple.ci/appels-offres"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="source-type">
                  Type de source
                </label>
                <select
                  id="source-type"
                  value={form.source_type}
                  onChange={(event) =>
                    updateForm("source_type", event.target.value as CollectorSourceType)
                  }
                  className={inputClass}
                >
                  <option value="html">Page HTML (Playwright)</option>
                  <option value="rss">Flux RSS / Atom</option>
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="source-sector">
                  Domaine par défaut
                </label>
                <input
                  id="source-sector"
                  value={form.default_sector}
                  onChange={(event) => updateForm("default_sector", event.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            {form.source_type === "html" && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor="item-selector">
                    Sélecteur CSS de chaque opportunité *
                  </label>
                  <input
                    id="item-selector"
                    required
                    value={form.item_selector}
                    onChange={(event) => updateForm("item_selector", event.target.value)}
                    placeholder="Ex. article.tender-card"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="title-selector">
                    Sélecteur du titre
                  </label>
                  <input
                    id="title-selector"
                    value={form.title_selector}
                    onChange={(event) => updateForm("title_selector", event.target.value)}
                    placeholder="Ex. h3 a"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="link-selector">
                    Sélecteur du lien
                  </label>
                  <input
                    id="link-selector"
                    value={form.link_selector}
                    onChange={(event) => updateForm("link_selector", event.target.value)}
                    placeholder="Ex. h3 a"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="reference-selector">
                    Sélecteur de la référence
                  </label>
                  <input
                    id="reference-selector"
                    value={form.reference_selector}
                    onChange={(event) => updateForm("reference_selector", event.target.value)}
                    placeholder="Ex. td:nth-child(1)"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="organization-selector">
                    Sélecteur de l&apos;organisme
                  </label>
                  <input
                    id="organization-selector"
                    value={form.organization_selector}
                    onChange={(event) => updateForm("organization_selector", event.target.value)}
                    placeholder="Ex. .organization"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="published-selector">
                    Sélecteur de la date de publication
                  </label>
                  <input
                    id="published-selector"
                    value={form.published_selector}
                    onChange={(event) => updateForm("published_selector", event.target.value)}
                    placeholder="Ex. time"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="deadline-selector">
                    Sélecteur de la date limite
                  </label>
                  <input
                    id="deadline-selector"
                    value={form.deadline_selector}
                    onChange={(event) => updateForm("deadline_selector", event.target.value)}
                    placeholder="Ex. .deadline"
                    className={inputClass}
                  />
                </div>
              </div>
            )}

            <div>
              <label className={labelClass} htmlFor="source-filter-keywords">
                Filtre par mots-clés (optionnel)
              </label>
              <input
                id="source-filter-keywords"
                value={form.filter_keywords}
                onChange={(event) => updateForm("filter_keywords", event.target.value)}
                placeholder="Ex. informatique, réseau, cyber, logiciel"
                className={inputClass}
              />
              <p className="mt-1 text-xs text-slate-500">
                Séparés par des virgules. Si renseigné, seuls les avis dont l&apos;intitulé
                contient au moins un de ces mots sont enregistrés (utile pour un portail
                généraliste).
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="source-city">
                  Ville par défaut (optionnel)
                </label>
                <input
                  id="source-city"
                  value={form.default_city}
                  onChange={(event) => updateForm("default_city", event.target.value)}
                  placeholder="Ex. Abidjan"
                  className={inputClass}
                />
              </div>
              <div className="flex items-end">
                <p className="text-xs text-slate-500">
                  {form.source_type === "html"
                    ? "Le sélecteur d'opportunité est requis pour une page HTML."
                    : "Pour un flux RSS, aucun sélecteur n'est nécessaire."}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setForm(EMPTY_FORM);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={saving || disabled}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Enregistrer la source
              </button>
            </div>
          </form>
        )}

        <div className="mt-5">
          {loading && sources.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Chargement des sources…
            </p>
          ) : sources.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-8 text-center">
              <Globe className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                Aucune source configurée
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Ajoutez un portail HTML ou un flux RSS pour lancer votre première collecte.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {sources.map((source) => (
                <li
                  key={source.id}
                  className="rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                          {source.source_type === "rss" ? (
                            <Rss className="h-4 w-4 text-orange-500" />
                          ) : (
                            <Code2 className="h-4 w-4 text-indigo-500" />
                          )}
                          {source.name}
                        </span>
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
                          {source.source_type}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                            source.active
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-slate-200 bg-slate-50 text-slate-500"
                          }`}
                        >
                          {source.active ? "Active" : "Inactive"}
                        </span>
                      </div>
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 block truncate text-xs text-indigo-600 hover:underline"
                      >
                        {source.url}
                      </a>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span>
                          Dernière collecte :{" "}
                          {source.last_run_at
                            ? new Date(source.last_run_at).toLocaleString("fr-FR")
                            : "jamais"}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-medium ${runStatusBadge(
                            source.last_status
                          )}`}
                        >
                          {source.last_status ?? "non exécutée"}
                        </span>
                        <span>{source.last_created_count} créé(s)</span>
                      </div>
                      {source.last_message && (
                        <p className="mt-1 text-xs text-amber-700">{source.last_message}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggle(source)}
                        disabled={busyId === source.id}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {source.active ? "Désactiver" : "Activer"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRun(source.id)}
                        disabled={disabled || busyId === source.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        {busyId === source.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                        Collecter
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(source)}
                        disabled={busyId === source.id}
                        className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                        aria-label="Supprimer la source"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {runResult && (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Résultat de la collecte
            </div>
            <p className="mt-1 text-xs text-slate-600">
              {runResult.total_fetched} élément(s) lus · {runResult.total_created} créé(s) ·{" "}
              {runResult.total_skipped} ignoré(s)
              {(runResult.total_filtered ?? 0) > 0
                ? ` · ${runResult.total_filtered} hors périmètre`
                : ""}
              {(runResult.total_expired ?? 0) > 0
                ? ` · ${runResult.total_expired} expiré(s) écarté(s)`
                : ""}
            </p>
            {runResult.results.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {runResult.results.map((result) => (
                  <li
                    key={result.source_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-slate-800">{result.source_name}</span>
                    <span className="text-slate-500">
                      {result.fetched} lus · {result.created} créés · {result.skipped} ignorés
                      {(result.filtered ?? 0) > 0 ? ` · ${result.filtered} hors périmètre` : ""}
                      {(result.expired ?? 0) > 0 ? ` · ${result.expired} expirés` : ""}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 font-medium ${runStatusBadge(
                        result.status
                      )}`}
                    >
                      {result.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {runResult.message && (
              <p className="mt-2 text-xs text-amber-700">{runResult.message}</p>
            )}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Notifications d&apos;échéances
            </h2>
            <p className="mt-1 max-w-2xl text-xs text-slate-500">
              Scannez les appels d&apos;offres dont la date limite approche. Une alerte unique est
              créée par échéance, puis visible dans la cloche du header. Le scan automatique tourne
              aussi en arrière-plan.
            </p>
          </div>
          <div className="flex items-end gap-2">
            <div>
              <label className={labelClass} htmlFor="horizon-days">
                Fenêtre (jours)
              </label>
              <input
                id="horizon-days"
                type="number"
                min={1}
                max={365}
                value={horizonDays}
                onChange={(event) => setHorizonDays(Number(event.target.value) || 7)}
                className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleScan()}
              disabled={disabled || scanning}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {scanning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Bell className="h-4 w-4" />
              )}
              Scanner les échéances
            </button>
          </div>
        </div>

        {scanResult && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs text-slate-700">
            {scanResult.scanned} échéance(s) dans la fenêtre de {scanResult.horizon_days} jour(s) ·{" "}
            <span className="font-semibold text-emerald-700">
              {scanResult.created} notification(s) créée(s)
            </span>{" "}
            · {scanResult.skipped} déjà existante(s)
          </div>
        )}
      </div>
    </div>
  );
}
