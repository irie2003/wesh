import { useEffect, useState, type FormEvent } from "react";
import { Building2, Database, RefreshCw, Server, Sparkles } from "lucide-react";
import { API_BASE_URL, apiClient } from "../services/api";
import { StatusBadge } from "../components/ui/StatusBadge";
import type { CompanyProfile, HealthResponse, MatchRunResponse, PublicSettings } from "../types/tender";

interface SettingsPageProps {
  health: HealthResponse | null;
  settings: PublicSettings | null;
  apiOnline: boolean;
  apiError: string | null;
  onRefresh: () => void;
}

function joinList(values: string[]) {
  return values.join(", ");
}

function splitList(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function SettingsPage({
  health,
  settings,
  apiOnline,
  apiError,
  onRefresh,
}: SettingsPageProps) {
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [activities, setActivities] = useState("");
  const [keywords, setKeywords] = useState("");
  const [sectors, setSectors] = useState("");
  const [cities, setCities] = useState("");
  const [excluded, setExcluded] = useState("");
  const [minScore, setMinScore] = useState(40);
  const [saving, setSaving] = useState(false);
  const [rematching, setRematching] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [matchResult, setMatchResult] = useState<MatchRunResponse | null>(null);

  useEffect(() => {
    if (!apiOnline) {
      setProfile(null);
      return;
    }
    void (async () => {
      const res = await apiClient.getCompanyProfile();
      if (res.ok && res.data) {
        setProfile(res.data);
        setCompanyName(res.data.company_name);
        setActivities(res.data.activities);
        setKeywords(joinList(res.data.keywords));
        setSectors(joinList(res.data.sectors));
        setCities(joinList(res.data.cities));
        setExcluded(joinList(res.data.excluded_keywords));
        setMinScore(res.data.min_match_score);
        setProfileError(null);
      } else {
        setProfileError(res.error);
      }
    })();
  }, [apiOnline]);

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setProfileError(null);
    const res = await apiClient.updateCompanyProfile({
      company_name: companyName.trim(),
      activities: activities.trim(),
      keywords: splitList(keywords),
      sectors: splitList(sectors),
      cities: splitList(cities),
      excluded_keywords: splitList(excluded),
      min_match_score: minScore,
    });
    if (res.ok && res.data) {
      setProfile(res.data);
      const rematch = await apiClient.rematchTenders();
      if (rematch.ok && rematch.data) {
        setMatchResult(rematch.data);
      }
    } else {
      setProfileError(res.error ?? "Enregistrement du profil impossible.");
    }
    setSaving(false);
  };

  const handleRematch = async () => {
    setRematching(true);
    setProfileError(null);
    const res = await apiClient.rematchTenders();
    if (res.ok && res.data) {
      setMatchResult(res.data);
    } else {
      setProfileError(res.error ?? "Le recalcul des scores a échoué.");
    }
    setRematching(false);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Diagnostic &amp; connexions API
            </h2>
            <p className="text-xs text-slate-500">
              État réel de la communication entre le frontend React et le backend FastAPI.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Tester la connexion</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Server className="h-4 w-4 text-slate-500" />
                Backend FastAPI
              </span>
              <StatusBadge state={apiOnline ? "ready" : "offline"} />
            </div>
            <p className="mt-2 break-all font-mono text-xs text-slate-600">{API_BASE_URL}</p>
            {apiError && <p className="mt-1 text-xs text-rose-600">{apiError}</p>}
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Database className="h-4 w-4 text-slate-500" />
                PostgreSQL
              </span>
              <StatusBadge
                state={
                  !apiOnline
                    ? "offline"
                    : health?.database_connected
                      ? "ready"
                      : "unconfigured"
                }
                label={
                  !apiOnline
                    ? "Inconnu"
                    : health?.database_connected
                      ? "Connectée"
                      : "Non joignable"
                }
              />
            </div>
            <p className="mt-2 text-xs text-slate-600">
              ORM SQLAlchemy configuré via la variable <code className="font-mono">DATABASE_URL</code>.
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Sparkles className="h-4 w-4 text-slate-500" />
                Moteur LLM (Qwen/Qwen3-8B)
              </span>
              <StatusBadge
                state={
                  !apiOnline
                    ? "offline"
                    : health?.llm_configured
                      ? "ready"
                      : "unconfigured"
                }
                label={
                  !apiOnline
                    ? "Inconnu"
                    : health?.llm_configured
                      ? "Clé présente"
                      : "Clé manquante"
                }
              />
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Modèle cible :{" "}
              <code className="font-mono">{settings?.llm_model ?? "Qwen/Qwen3-8B"}</code>
            </p>
            <p className="mt-1 break-all text-xs text-slate-500">
              Endpoint : <code className="font-mono">{settings?.llm_base_url ?? "https://api.featherless.ai/v1"}</code>
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900">État des modules backend</h3>
        <p className="mt-1 text-xs text-slate-500">
          Inventaire renvoyé par <code className="font-mono">GET /api/v1/health</code>.
        </p>

        {health?.modules && health.modules.length > 0 ? (
          <div className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
            {health.modules.map((mod) => (
              <div
                key={mod.name}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">{mod.name}</p>
                  <p className="text-xs text-slate-500">{mod.detail}</p>
                </div>
                <StatusBadge state={mod.state} />
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
            Impossible de récupérer la liste des modules tant que le serveur FastAPI n&apos;est pas
            démarré. Consultez le fichier <code className="font-mono">README.md</code> pour lancer
            le backend localement ou via Docker Compose.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-start gap-3">
          <Building2 className="mt-0.5 h-5 w-5 text-indigo-600" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Profil entreprise & matching</h3>
            <p className="mt-1 text-xs text-slate-500">
              Les mots-clés, secteurs et villes servent à scorer automatiquement chaque appel
              d&apos;offres collecté (Phase 5). Aucune donnée n&apos;est inventée : laissez vide
              tant que le profil n&apos;est pas renseigné.
            </p>
          </div>
        </div>

        {profileError && (
          <p className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {profileError}
          </p>
        )}

        <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Nom de l&apos;entreprise
              </label>
              <input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                disabled={!apiOnline}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-50"
                placeholder="Ex. Solutions IT Abidjan"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Score minimum d&apos;alerte ({minScore})
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                disabled={!apiOnline}
                className="w-full"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Activités</label>
            <textarea
              value={activities}
              onChange={(e) => setActivities(e.target.value)}
              disabled={!apiOnline}
              rows={3}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-50"
              placeholder="Infogérance, cybersécurité, déploiement réseaux, ERP…"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Mots-clés (séparés par des virgules)
              </label>
              <input
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                disabled={!apiOnline}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-50"
                placeholder="réseau, firewall, cloud, sap"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Secteurs
              </label>
              <input
                value={sectors}
                onChange={(e) => setSectors(e.target.value)}
                disabled={!apiOnline}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-50"
                placeholder="Cybersécurité, Cloud & Infra"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">Villes</label>
              <input
                value={cities}
                onChange={(e) => setCities(e.target.value)}
                disabled={!apiOnline}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-50"
                placeholder="Abidjan, Yamoussoukro"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Mots-clés exclus
              </label>
              <input
                value={excluded}
                onChange={(e) => setExcluded(e.target.value)}
                disabled={!apiOnline}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-50"
                placeholder="BTP, génie civil"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={!apiOnline || saving}
              className="rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? "Enregistrement…" : "Enregistrer le profil"}
            </button>
            <button
              type="button"
              onClick={() => void handleRematch()}
              disabled={!apiOnline || rematching}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {rematching ? "Calcul…" : "Recalculer les scores"}
            </button>
            {profile && (
              <span className="text-xs text-slate-500">
                Dernière mise à jour :{" "}
                {new Intl.DateTimeFormat("fr-FR", {
                  dateStyle: "short",
                  timeStyle: "short",
                }).format(new Date(profile.updated_at))}
              </span>
            )}
          </div>
          {matchResult && (
            <p className="text-xs text-emerald-700">
              Matching terminé : {matchResult.scanned} scanné(s), {matchResult.updated}{" "}
              mis à jour, {matchResult.matched} au-dessus du seuil ({matchResult.min_match_score}
              %).
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
