import { useState, type FormEvent } from "react";
import { Briefcase, CheckSquare, Plus, Trash2, X } from "lucide-react";
import { EmptyStateCard } from "../components/ui/EmptyStateCard";
import { apiClient } from "../services/api";
import type { ApplicationItem, ApplicationStatus, TenderItem } from "../types/tender";

interface ApplicationsPageProps {
  applications: ApplicationItem[];
  tenders: TenderItem[];
  apiOnline: boolean;
  dbReady: boolean;
  onDataChanged: () => Promise<void>;
}

const STATUS_LABELS: Record<ApplicationStatus, string> = {
  draft: "Brouillon",
  in_preparation: "En préparation",
  submitted: "Soumis",
  won: "Attribué",
  lost: "Non retenu",
};

export function ApplicationsPage({
  applications,
  tenders,
  apiOnline,
  dbReady,
  onDataChanged,
}: ApplicationsPageProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [tenderId, setTenderId] = useState<string>("");
  const [ownerName, setOwnerName] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canCreate = apiOnline && dbReady && tenders.length > 0;

  const counts = {
    draft: applications.filter((a) => a.status === "draft").length,
    in_preparation: applications.filter((a) => a.status === "in_preparation").length,
    submitted: applications.filter((a) => a.status === "submitted").length,
    closed: applications.filter((a) => a.status === "won" || a.status === "lost").length,
  };

  const pipelineCards = [
    { id: "draft", label: "Brouillon", count: counts.draft },
    { id: "in_preparation", label: "En préparation", count: counts.in_preparation },
    { id: "submitted", label: "Soumis", count: counts.submitted },
    { id: "closed", label: "Attribué / Clôturé", count: counts.closed },
  ];

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!tenderId) return;
    setErrorMsg(null);
    setSubmitting(true);

    const res = await apiClient.createApplication({
      tender_id: Number(tenderId),
      owner_name: ownerName.trim() || null,
      notes: notes.trim() || null,
    });

    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? "Impossible de créer la candidature.");
      return;
    }

    setOwnerName("");
    setNotes("");
    setModalOpen(false);
    await onDataChanged();
  };

  const handleToggleChecklist = async (app: ApplicationItem, itemId: string) => {
    const updatedChecklist = app.checklist.map((item) =>
      item.id === itemId ? { ...item, done: !item.done } : item
    );
    const res = await apiClient.updateApplication(app.id, { checklist: updatedChecklist });
    if (!res.ok) {
      setErrorMsg(res.error ?? "Impossible de mettre à jour la checklist.");
      return;
    }
    await onDataChanged();
  };

  const handleStatusChange = async (appId: number, status: ApplicationStatus) => {
    const res = await apiClient.updateApplication(appId, { status });
    if (!res.ok) {
      setErrorMsg(res.error ?? "Impossible de changer le statut.");
      return;
    }
    await onDataChanged();
  };

  const handleDelete = async (appId: number) => {
    const res = await apiClient.deleteApplication(appId);
    if (!res.ok) {
      setErrorMsg(res.error ?? "Impossible de supprimer la candidature.");
      return;
    }
    await onDataChanged();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Pipeline des candidatures &amp; dossiers de soumission
          </h2>
          <p className="text-xs text-slate-500">
            Chaque candidature inclut une checklist de conformité administrative et technique.
          </p>
        </div>

        <button
          type="button"
          disabled={!canCreate}
          onClick={() => {
            setErrorMsg(null);
            setTenderId(tenders[0] ? String(tenders[0].id) : "");
            setModalOpen(true);
          }}
          title={
            canCreate
              ? "Créer un dossier de candidature"
              : "Enregistrez d'abord au moins un appel d'offres (avec PostgreSQL actif)"
          }
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
            canCreate
              ? "bg-indigo-600 text-white hover:bg-indigo-700"
              : "cursor-not-allowed bg-slate-200 text-slate-500"
          }`}
        >
          <Plus className="h-4 w-4" />
          <span>Nouvelle candidature</span>
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {pipelineCards.map((col) => (
          <div
            key={col.id}
            className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {col.label}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {col.count}
              </span>
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
              <CheckSquare className="h-3.5 w-3.5 text-slate-400" />
              <span>
                {col.count === 0 ? "Aucun dossier dans cette étape" : `${col.count} dossier(s)`}
              </span>
            </div>
          </div>
        ))}
      </div>

      {applications.length === 0 ? (
        <EmptyStateCard
          icon={Briefcase}
          title="Aucune candidature enregistrée"
          description="Initialisez un dossier de soumission à partir d'un appel d'offres enregistré pour suivre l'avancement des pièces et checklists."
          endpoint="GET / POST /api/v1/applications"
          moduleState={!apiOnline ? "offline" : dbReady ? "ready" : "unconfigured"}
          badgeLabel={
            !apiOnline ? "Backend hors ligne" : dbReady ? "CRUD PostgreSQL prêt" : "DB non prête"
          }
        />
      ) : (
        <div className="space-y-4">
          {applications.map((app) => {
            const doneCount = app.checklist.filter((c) => c.done).length;
            return (
              <div
                key={app.id}
                className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{app.tender_title}</h3>
                    <p className="text-xs text-slate-500">
                      {app.tender_organization}
                      {app.owner_name ? ` · Responsable : ${app.owner_name}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={app.status}
                      onChange={(e) =>
                        void handleStatusChange(app.id, e.target.value as ApplicationStatus)
                      }
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700"
                    >
                      {Object.entries(STATUS_LABELS).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void handleDelete(app.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Supprimer la candidature"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
                    <span className="font-medium text-slate-700">Checklist de soumission</span>
                    <span>
                      {doneCount}/{app.checklist.length} complété(s)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    {app.checklist.map((item) => (
                      <label
                        key={item.id}
                        className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-700 hover:bg-slate-100"
                      >
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() => void handleToggleChecklist(app, item.id)}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className={item.done ? "line-through text-slate-400" : ""}>
                          {item.label}
                        </span>
                      </label>
                    ))}
                  </div>
                  {app.notes && (
                    <p className="mt-3 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                      {app.notes}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Nouvelle candidature</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Appel d&apos;offres ciblé *
                </label>
                <select
                  required
                  value={tenderId}
                  onChange={(e) => setTenderId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {tenders.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.organization})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Responsable du dossier
                </label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Nom du chef de projet / bid manager"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Notes</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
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
                  {submitting ? "Création..." : "Créer le dossier"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
