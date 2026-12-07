import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  FileScan,
  ListChecks,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { EmptyStateCard } from "../components/ui/EmptyStateCard";
import { StatusBadge } from "../components/ui/StatusBadge";
import { apiClient } from "../services/api";
import type { HealthResponse, TenderAnalysisItem, TenderItem } from "../types/tender";

interface AnalysisPageProps {
  health: HealthResponse | null;
  tenders: TenderItem[];
  analyses: TenderAnalysisItem[];
  apiOnline: boolean;
  dbReady: boolean;
  onDataChanged: () => Promise<void>;
}

export function AnalysisPage({
  health,
  tenders,
  analyses,
  apiOnline,
  dbReady,
  onDataChanged,
}: AnalysisPageProps) {
  const llmReady = Boolean(health?.llm_configured);
  const canAnalyze = apiOnline && dbReady && llmReady;

  const [selectedTenderId, setSelectedTenderId] = useState<string>("");
  const [companyProfile, setCompanyProfile] = useState("");
  const [rawText, setRawText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeAnalysis, setActiveAnalysis] = useState<TenderAnalysisItem | null>(
    analyses[0] ?? null
  );

  useEffect(() => {
    if (analyses.length === 0) {
      setActiveAnalysis(null);
      return;
    }
    if (!activeAnalysis || !analyses.some((a) => a.id === activeAnalysis.id)) {
      setActiveAnalysis(analyses[0]);
    }
  }, [analyses, activeAnalysis]);

  const handleAnalyze = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    const formData = new FormData();
    if (selectedTenderId) {
      formData.append("tender_id", selectedTenderId);
    }
    if (companyProfile.trim()) {
      formData.append("company_profile", companyProfile.trim());
    }
    if (rawText.trim()) {
      formData.append("raw_text", rawText.trim());
    }
    if (file) {
      formData.append("file", file);
    }

    const res = await apiClient.analyzeTender(formData);
    setSubmitting(false);

    if (!res.ok || !res.data) {
      setErrorMsg(res.error ?? "L'analyse IA a échoué.");
      return;
    }

    setFile(null);
    setRawText("");
    setActiveAnalysis(res.data);
    await onDataChanged();
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              1. Extraction PDF
            </span>
            <StatusBadge state={apiOnline ? "ready" : "offline"} />
          </div>
          <p className="mt-2 text-sm font-semibold text-slate-900">PyMuPDF</p>
          <p className="mt-1 text-xs text-slate-500">
            Lecture rapide des TdR et DAO au format PDF natif.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              2. OCR Documents scannés
            </span>
            <StatusBadge state={apiOnline ? "ready" : "offline"} />
          </div>
          <p className="mt-2 text-sm font-semibold text-slate-900">Tesseract OCR (FR / EN)</p>
          <p className="mt-1 text-xs text-slate-500">
            Reconnaissance optique automatique des pages scannées ou images.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              3. Analyse &amp; Scoring
            </span>
            <StatusBadge
              state={!apiOnline ? "offline" : llmReady ? "ready" : "unconfigured"}
              label={!apiOnline ? "Hors ligne" : llmReady ? "Clé configurée" : "Clé manquante"}
            />
          </div>
          <p className="mt-2 text-sm font-semibold text-slate-900">Qwen/Qwen3-8B</p>
          <p className="mt-1 text-xs text-slate-500">
            Extraction des dates limites, exigences techniques, éligibilité et score /100.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-900">
            Analyser un dossier d&apos;appel d&apos;offres (DAO / TdR)
          </h2>
          <p className="text-xs text-slate-500">
            Importez un PDF/image/texte ou sélectionnez un appel d&apos;offres déjà enregistré pour
            lancer l&apos;extraction et l&apos;analyse structurée via le moteur IA.
          </p>
        </div>

        {errorMsg && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            {errorMsg}
          </div>
        )}

        <form onSubmit={(e) => void handleAnalyze(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Appel d&apos;offres cible (optionnel)
              </label>
              <select
                value={selectedTenderId}
                onChange={(e) => setSelectedTenderId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="">Créer automatiquement un nouvel AO depuis le document</option>
                {tenders.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.organization})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Document DAO / TdR (PDF, PNG/JPG, TXT — max 20 Mo)
              </label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Texte complémentaire / TdR collé (optionnel)
              </label>
              <textarea
                rows={3}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Collez ici le contenu d'un avis ou des clauses spécifiques..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Profil / compétences de votre entreprise (pour affiner le scoring)
              </label>
              <textarea
                rows={3}
                value={companyProfile}
                onChange={(e) => setCompanyProfile(e.target.value)}
                placeholder="Ex. ESN basée à Abidjan spécialisée en cloud, cybersécurité, développement web/mobile et intégration ERP..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <FileScan className="h-4 w-4 text-slate-400" />
              <span>
                Modèle configuré :{" "}
                <strong className="font-medium text-slate-700">
                  {health?.llm_model ?? "Qwen/Qwen3-8B"}
                </strong>
              </span>
            </div>

            <button
              type="submit"
              disabled={!canAnalyze || submitting}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                canAnalyze && !submitting
                  ? "bg-indigo-600 text-white hover:bg-indigo-700"
                  : "cursor-not-allowed bg-slate-200 text-slate-500"
              }`}
            >
              <UploadCloud className="h-4 w-4" />
              <span>{submitting ? "Extraction & analyse IA..." : "Lancer l'analyse IA"}</span>
            </button>
          </div>
        </form>
      </div>

      {analyses.length === 0 ? (
        <EmptyStateCard
          icon={Sparkles}
          title="Aucune analyse IA enregistrée"
          description="Importez un document TdR/DAO ou collez le texte d'un appel d'offres ci-dessus pour obtenir la synthèse, les échéances, les exigences et le score IA."
          endpoint="POST /api/v1/analysis/analyze"
          moduleState={!apiOnline ? "offline" : llmReady ? "ready" : "unconfigured"}
          badgeLabel={
            !apiOnline
              ? "Backend hors ligne"
              : llmReady
                ? "Pipeline OCR + IA prêt"
                : "Clé LLM manquante"
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">
              Analyses effectuées ({analyses.length})
            </h3>
            <div className="space-y-2">
              {analyses.map((item) => {
                const selected = activeAnalysis?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveAnalysis(item)}
                    className={`w-full rounded-lg border p-3 text-left transition-colors ${
                      selected
                        ? "border-indigo-500 bg-indigo-50/70"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-xs font-semibold text-slate-900">
                        {item.tender_title}
                      </p>
                      <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        {Math.round(item.relevance_score ?? 0)}/100
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">{item.tender_organization}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {activeAnalysis && (
            <div className="space-y-5 rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-xs font-medium uppercase tracking-wider text-indigo-600">
                    {activeAnalysis.tender_sector}
                  </span>
                  <h3 className="mt-0.5 text-lg font-semibold text-slate-900">
                    {activeAnalysis.tender_title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeAnalysis.tender_organization} · Modèle :{" "}
                    {activeAnalysis.model_used ?? "IA"}
                    {activeAnalysis.extraction_method
                      ? ` · Extraction : ${activeAnalysis.extraction_method}`
                      : ""}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-center">
                  <span className="block text-[11px] font-medium text-emerald-700">Pertinence</span>
                  <span className="text-xl font-bold text-emerald-800">
                    {Math.round(activeAnalysis.relevance_score ?? 0)}/100
                  </span>
                </div>
              </div>

              {activeAnalysis.summary && (
                <div>
                  <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Synthèse exécutive
                  </h4>
                  <p className="text-sm leading-relaxed text-slate-700">{activeAnalysis.summary}</p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700">
                    <CalendarClock className="h-4 w-4 text-amber-600" />
                    Échéances extraites
                  </h4>
                  {activeAnalysis.extracted_deadlines.length === 0 ? (
                    <p className="text-xs text-slate-500">Aucune date explicite détectée.</p>
                  ) : (
                    <ul className="space-y-1.5 text-xs">
                      {activeAnalysis.extracted_deadlines.map((d, idx) => (
                        <li key={idx} className="flex justify-between gap-2 text-slate-700">
                          <span className="font-medium">{d.label}</span>
                          <span className="text-amber-800">{d.date_text}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700">
                    <AlertTriangle className="h-4 w-4 text-rose-600" />
                    Risques &amp; points de vigilance
                  </h4>
                  {activeAnalysis.risks_and_alerts.length === 0 ? (
                    <p className="text-xs text-slate-500">Aucun risque critique signalé.</p>
                  ) : (
                    <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700">
                      {activeAnalysis.risks_and_alerts.map((r, idx) => (
                        <li key={idx}>{r}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700">
                    <ListChecks className="h-4 w-4 text-indigo-600" />
                    Exigences techniques
                  </h4>
                  <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700">
                    {activeAnalysis.key_requirements.map((req, idx) => (
                      <li key={idx}>{req}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Conditions d&apos;éligibilité
                  </h4>
                  <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700">
                    {activeAnalysis.eligibility_conditions.map((cond, idx) => (
                      <li key={idx}>{cond}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
