import type {
  ApiListResponse,
  ApplicationCreatePayload,
  ApplicationItem,
  ApplicationStatus,
  AssistantChatResponse,
  ChatMessage,
  ChecklistItem,
  CollectorRunResponse,
  CollectorSource,
  CollectorSourceListResponse,
  CollectorSourcePayload,
  CompanyDocumentItem,
  CompanyProfile,
  CompanyProfilePayload,
  DashboardAnalytics,
  DashboardSummary,
  DeadlineScanResponse,
  HealthResponse,
  MatchRunResponse,
  NotificationItem,
  PublicSettings,
  TenderAnalysisItem,
  TenderCreatePayload,
  TenderItem,
  TenderSearchParams,
  TenderStatus,
} from "../types/tender";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000/api/v1";

export interface ApiResult<T> {
  ok: boolean;
  data: T | null;
  error: string | null;
}

interface RequestOptions extends RequestInit {
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 15_000;

async function requestJson<T>(
  path: string,
  options: RequestOptions = {}
): Promise<ApiResult<T>> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal, ...init } = options;
  const controller = new AbortController();
  let timedOut = false;

  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", forwardAbort, { once: true });
  }

  try {
    const isFormData = init.body instanceof FormData;
    const headers: HeadersInit = isFormData
      ? { Accept: "application/json", ...init.headers }
      : { Accept: "application/json", "Content-Type": "application/json", ...init.headers };

    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = `Erreur HTTP ${response.status} sur ${path}`;
      try {
        const body = (await response.json()) as { detail?: string; message?: string };
        if (body.detail) detail = body.detail;
        else if (body.message) detail = body.message;
      } catch {
        // Ignorer l'absence de corps JSON
      }
      return { ok: false, data: null, error: detail };
    }

    if (response.status === 204) {
      return { ok: true, data: null, error: null };
    }

    const data = (await response.json()) as T;
    return { ok: true, data, error: null };
  } catch (err) {
    const message = timedOut
      ? `Délai dépassé (${Math.round(timeoutMs / 1000)} s) : le backend ne répond pas.`
      : err instanceof Error
        ? err.message
        : "Impossible de contacter l'API backend.";
    return {
      ok: false,
      data: null,
      error: message,
    };
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener("abort", forwardAbort);
  }
}

export const apiClient = {
  getHealth: (signal?: AbortSignal) => requestJson<HealthResponse>("/health", { signal }),
  getDashboardSummary: (signal?: AbortSignal) =>
    requestJson<DashboardSummary>("/dashboard/summary", { signal }),
  getDashboardAnalytics: (signal?: AbortSignal) =>
    requestJson<DashboardAnalytics>("/dashboard/analytics", { signal }),

  getTenders: (params?: TenderSearchParams, signal?: AbortSignal) => {
    const search = new URLSearchParams();
    if (params?.q?.trim()) search.set("q", params.q.trim());
    if (params?.status) search.set("status", params.status);
    if (params?.sector) search.set("sector", params.sector);
    if (params?.country) search.set("country", params.country);
    if (params?.skip != null) search.set("skip", String(params.skip));
    if (params?.limit != null) search.set("limit", String(params.limit));
    const qs = search.toString();
    return requestJson<ApiListResponse<TenderItem>>(`/tenders${qs ? `?${qs}` : ""}`, { signal });
  },
  createTender: (payload: TenderCreatePayload) =>
    requestJson<TenderItem>("/tenders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTenderStatus: (id: number, status: TenderStatus) =>
    requestJson<TenderItem>(`/tenders/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  deleteTender: (id: number) => requestJson<void>(`/tenders/${id}`, { method: "DELETE" }),

  getApplications: (signal?: AbortSignal) =>
    requestJson<ApiListResponse<ApplicationItem>>("/applications", { signal }),
  createApplication: (payload: ApplicationCreatePayload) =>
    requestJson<ApplicationItem>("/applications", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateApplication: (
    id: number,
    payload: { status?: ApplicationStatus; checklist?: ChecklistItem[]; notes?: string | null }
  ) =>
    requestJson<ApplicationItem>(`/applications/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteApplication: (id: number) =>
    requestJson<void>(`/applications/${id}`, { method: "DELETE" }),

  getDocuments: (signal?: AbortSignal) =>
    requestJson<ApiListResponse<CompanyDocumentItem>>("/documents", { signal }),
  uploadDocument: (formData: FormData) =>
    requestJson<CompanyDocumentItem>("/documents", {
      method: "POST",
      body: formData,
      timeoutMs: 60_000,
    }),
  deleteDocument: (id: number) => requestJson<void>(`/documents/${id}`, { method: "DELETE" }),
  getDocumentDownloadUrl: (id: number) => `${API_BASE_URL}/documents/${id}/download`,

  getNotifications: (signal?: AbortSignal) =>
    requestJson<{ items: NotificationItem[]; unread_count: number }>("/notifications", { signal }),
  markNotificationRead: (id: number) =>
    requestJson<NotificationItem>(`/notifications/${id}/read`, { method: "PATCH" }),
  markAllNotificationsRead: () =>
    requestJson<{ updated: number }>("/notifications/mark-all-read", { method: "POST" }),

  getSettings: (signal?: AbortSignal) => requestJson<PublicSettings>("/settings", { signal }),
  getCompanyProfile: (signal?: AbortSignal) =>
    requestJson<CompanyProfile>("/settings/profile", { signal }),
  updateCompanyProfile: (payload: CompanyProfilePayload) =>
    requestJson<CompanyProfile>("/settings/profile", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  rematchTenders: () =>
    requestJson<MatchRunResponse>("/settings/profile/rematch", { method: "POST", timeoutMs: 60_000 }),

  getCollectorSources: (signal?: AbortSignal) =>
    requestJson<CollectorSourceListResponse>("/search/sources", { signal }),
  createCollectorSource: (payload: CollectorSourcePayload) =>
    requestJson<CollectorSource>("/search/sources", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCollectorSource: (id: number, payload: Partial<CollectorSourcePayload>) =>
    requestJson<CollectorSource>(`/search/sources/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteCollectorSource: (id: number) =>
    requestJson<void>(`/search/sources/${id}`, { method: "DELETE" }),
  runCollector: (payload?: { source_ids?: number[] | null }) =>
    requestJson<CollectorRunResponse>("/search/run", {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
      timeoutMs: 180_000,
    }),
  scanDeadlines: (horizonDays?: number) =>
    requestJson<DeadlineScanResponse>(
      `/notifications/scan-deadlines${
        horizonDays ? `?horizon_days=${horizonDays}` : ""
      }`,
      { method: "POST", timeoutMs: 60_000 }
    ),

  getAnalyses: (signal?: AbortSignal) =>
    requestJson<TenderAnalysisItem[]>("/analysis", { signal }),
  analyzeTender: (formData: FormData) =>
    requestJson<TenderAnalysisItem>("/analysis/analyze", {
      method: "POST",
      body: formData,
      timeoutMs: 200_000,
    }),

  chatWithAssistant: (payload: {
    message: string;
    tender_id?: number | null;
    history?: ChatMessage[];
  }) =>
    requestJson<AssistantChatResponse>("/assistant/chat", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 200_000,
    }),
};
