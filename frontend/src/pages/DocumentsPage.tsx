import { useState, type FormEvent } from "react";
import { Download, FolderOpen, ShieldCheck, Trash2, Upload, X } from "lucide-react";
import { EmptyStateCard } from "../components/ui/EmptyStateCard";
import { apiClient } from "../services/api";
import type { CompanyDocumentItem } from "../types/tender";

interface DocumentsPageProps {
  documents: CompanyDocumentItem[];
  apiOnline: boolean;
  dbReady: boolean;
  onDataChanged: () => Promise<void>;
}

const DOCUMENT_CATEGORIES = [
  {
    name: "Pièces légales & fiscales",
    hint: "RCCM, Déclaration Fiscale d'Existence (DFE), Attestation de régularité fiscale, CNPS",
  },
  {
    name: "Références & attestations",
    hint: "Attestations de bonne exécution, marchés IT similaires en Côte d'Ivoire",
  },
  {
    name: "Équipe & certifications",
    hint: "CV des consultants clés, diplômes et certifications éditeurs/cloud",
  },
];

export function DocumentsPage({
  documents,
  apiOnline,
  dbReady,
  onDataChanged,
}: DocumentsPageProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(DOCUMENT_CATEGORIES[0].name);
  const [expiresAt, setExpiresAt] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canMutate = apiOnline && dbReady;

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) {
      setErrorMsg("Veuillez sélectionner un fichier à importer.");
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    const formData = new FormData();
    formData.append("title", title.trim());
    formData.append("category", category);
    if (expiresAt) {
      formData.append("expires_at", new Date(`${expiresAt}T00:00:00Z`).toISOString());
    }
    formData.append("file", file);

    const res = await apiClient.uploadDocument(formData);
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error ?? "Échec de l'import du document.");
      return;
    }

    setTitle("");
    setExpiresAt("");
    setFile(null);
    setModalOpen(false);
    await onDataChanged();
  };

  const handleDelete = async (id: number) => {
    const res = await apiClient.deleteDocument(id);
    if (!res.ok) {
      setErrorMsg(res.error ?? "Impossible de supprimer le document.");
      return;
    }
    await onDataChanged();
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {DOCUMENT_CATEGORIES.map((cat) => {
          const count = documents.filter((d) => d.category === cat.name).length;
          return (
            <div
              key={cat.name}
              className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center gap-2 text-slate-800">
                <ShieldCheck className="h-4 w-4 text-indigo-600" />
                <h3 className="text-sm font-semibold">{cat.name}</h3>
              </div>
              <p className="mt-2 text-xs text-slate-500">{cat.hint}</p>
              <p className="mt-3 text-xs font-medium text-slate-700">{count} document(s) archivé(s)</p>
            </div>
          );
        })}
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {errorMsg}
        </div>
      )}

      <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Coffre-fort documentaire de l&apos;entreprise ({documents.length})
            </h2>
            <p className="text-xs text-slate-500">
              Centralisez les pièces réutilisables dans vos dossiers de soumission et suivez leurs
              dates d&apos;expiration.
            </p>
          </div>
          <button
            type="button"
            disabled={!canMutate}
            onClick={() => {
              setErrorMsg(null);
              setModalOpen(true);
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
              canMutate
                ? "bg-indigo-600 text-white hover:bg-indigo-700"
                : "cursor-not-allowed bg-slate-200 text-slate-500"
            }`}
          >
            <Upload className="h-4 w-4" />
            <span>Ajouter un document</span>
          </button>
        </div>

        {documents.length === 0 ? (
          <EmptyStateCard
            icon={FolderOpen}
            title="Aucun document entreprise stocké"
            description="Importez vos pièces administratives, références techniques et CV pour les associer facilement à vos soumissions."
            endpoint="POST /api/v1/documents"
            moduleState={!apiOnline ? "offline" : dbReady ? "ready" : "unconfigured"}
            badgeLabel={
              !apiOnline ? "Backend hors ligne" : dbReady ? "Stockage PostgreSQL prêt" : "DB non prête"
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-3 pr-4 font-medium">Document</th>
                  <th className="py-3 pr-4 font-medium">Catégorie</th>
                  <th className="py-3 pr-4 font-medium">Fichier</th>
                  <th className="py-3 pr-4 font-medium">Expiration</th>
                  <th className="py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-medium text-slate-900">{doc.title}</td>
                    <td className="py-3 pr-4 text-xs text-slate-600">{doc.category}</td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500">{doc.filename}</td>
                    <td className="py-3 pr-4 text-xs text-slate-500">
                      {doc.expires_at
                        ? new Intl.DateTimeFormat("fr-FR").format(new Date(doc.expires_at))
                        : "Sans expiration"}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <a
                          href={apiClient.getDocumentDownloadUrl(doc.id)}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-md p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"
                          title="Télécharger"
                        >
                          <Download className="h-4 w-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleDelete(doc.id)}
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Importer un document</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleUpload(e)} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Intitulé du document *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex. Attestation de régularité fiscale 2026"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Catégorie *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {DOCUMENT_CATEGORIES.map((cat) => (
                    <option key={cat.name} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Date d&apos;expiration (optionnel)
                </label>
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Fichier (PDF, DOCX, image — max 20 Mo) *
                </label>
                <input
                  type="file"
                  required
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600"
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
                  {submitting ? "Envoi..." : "Importer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
