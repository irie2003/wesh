import { useState, type FormEvent } from "react";
import { Bot, Send, Sparkles } from "lucide-react";
import { StatusBadge } from "../components/ui/StatusBadge";
import { apiClient } from "../services/api";
import type { ChatMessage, HealthResponse, TenderItem } from "../types/tender";

interface AssistantPageProps {
  health: HealthResponse | null;
  tenders: TenderItem[];
  apiOnline: boolean;
}

const STARTER_PROMPTS = [
  "Résume les conditions d'éligibilité et pièces obligatoires.",
  "Quels sont les principaux risques ou points de vigilance de ce dossier ?",
  "Propose un plan structuré pour le mémoire technique IT.",
];

export function AssistantPage({ health, tenders, apiOnline }: AssistantPageProps) {
  const llmConfigured = Boolean(health?.llm_configured);
  const canChat = apiOnline && llmConfigured;

  const [selectedTenderId, setSelectedTenderId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || !canChat || sending) return;

    setErrorMsg(null);
    const nextHistory = [...messages, { role: "user" as const, content: trimmed }];
    setMessages(nextHistory);
    setInput("");
    setSending(true);

    const res = await apiClient.chatWithAssistant({
      message: trimmed,
      tender_id: selectedTenderId ? Number(selectedTenderId) : null,
      history: messages,
    });

    setSending(false);

    if (!res.ok || !res.data) {
      setErrorMsg(res.error ?? "Impossible de joindre l'assistant IA.");
      return;
    }

    setMessages((prev) => [...prev, { role: "assistant", content: res.data!.reply }]);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <div className="flex h-[calc(100vh-9rem)] min-h-[500px] flex-col rounded-xl border border-slate-200/80 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Assistant IA TENDER AI (Qwen/Qwen3-8B)
            </h2>
            <p className="text-xs text-slate-500">
              Aide à la lecture de TdR, vérification d&apos;éligibilité et rédaction technique
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedTenderId}
            onChange={(e) => setSelectedTenderId(e.target.value)}
            className="max-w-xs rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700"
          >
            <option value="">Contexte global (tous les AO &amp; documents)</option>
            {tenders.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} ({t.organization})
              </option>
            ))}
          </select>

          <StatusBadge
            state={!apiOnline ? "offline" : llmConfigured ? "ready" : "unconfigured"}
            label={
              !apiOnline
                ? "Backend hors ligne"
                : llmConfigured
                  ? "Moteur IA opérationnel"
                  : "Clé LLM manquante"
            }
          />
        </div>
      </div>

      {errorMsg && (
        <div className="mx-5 mt-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
          {errorMsg}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-5">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Sparkles className="h-7 w-7" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900">
              {canChat
                ? "Posez une question à votre assistant appels d'offres"
                : "Assistant en attente de connexion au moteur IA"}
            </h3>
            <p className="mt-1.5 max-w-lg text-xs text-slate-600">
              Sélectionnez un appel d&apos;offres ci-dessus pour que le moteur IA s&apos;appuie sur son
              analyse, ses pièces jointes et les documents de votre entreprise.
            </p>

            {canChat && (
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-3xl whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-800"
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                  Le moteur IA rédige sa réponse...
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="border-t border-slate-200 bg-slate-50/70 p-4"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            disabled={!canChat || sending}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              canChat
                ? "Posez votre question sur un appel d'offres, une exigence ou un mémoire technique..."
                : "Configurez le backend et LLM_API_KEY pour discuter..."
            }
            className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100"
          />
          <button
            type="submit"
            disabled={!canChat || sending || !input.trim()}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium ${
              canChat && !sending && input.trim()
                ? "bg-indigo-600 text-white hover:bg-indigo-700"
                : "cursor-not-allowed bg-slate-200 text-slate-500"
            }`}
          >
            <Send className="h-4 w-4" />
            <span>Envoyer</span>
          </button>
        </div>
      </form>
    </div>
  );
}
