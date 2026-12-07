import { useCallback, useEffect, useState } from "react";
import { Header } from "./components/layout/Header";
import { Sidebar } from "./components/layout/Sidebar";
import { AnalysisPage } from "./pages/AnalysisPage";
import { ApplicationsPage } from "./pages/ApplicationsPage";
import { AssistantPage } from "./pages/AssistantPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DocumentsPage } from "./pages/DocumentsPage";
import { SearchPage } from "./pages/SearchPage";
import { SettingsPage } from "./pages/SettingsPage";
import { TendersPage } from "./pages/TendersPage";
import { apiClient } from "./services/api";
import type {
  ApplicationItem,
  CompanyDocumentItem,
  DashboardAnalytics,
  DashboardSummary,
  HealthResponse,
  NotificationItem,
  PageId,
  PublicSettings,
  TenderAnalysisItem,
  TenderItem,
} from "./types/tender";

const PAGE_METADATA: Record<PageId, { title: string; subtitle: string }> = {
  dashboard: {
    title: "Tableau de bord",
    subtitle: "Vue synthétique des appels d'offres IT privés en Côte d'Ivoire",
  },
  tenders: {
    title: "Appels d'offres",
    subtitle: "Répertoire structuré des marchés et opportunités détectées",
  },
  search: {
    title: "Recherche & Collecte",
    subtitle: "Sources Playwright/RSS et alertes d'échéances",
  },
  analysis: {
    title: "Analyse IA",
    subtitle: "Extraction PyMuPDF / Tesseract OCR et évaluation par Qwen/Qwen3-8B",
  },
  applications: {
    title: "Candidatures",
    subtitle: "Suivi des soumissions et préparation des dossiers",
  },
  documents: {
    title: "Documents",
    subtitle: "Coffre-fort administratif et technique de l'entreprise",
  },
  assistant: {
    title: "Assistant IA",
    subtitle: "Accompagnement conversationnel propulsé par Qwen/Qwen3-8B",
  },
  settings: {
    title: "Paramètres",
    subtitle: "Connexions API, PostgreSQL et configuration système",
  },
};

export function App() {
  const [activePage, setActivePage] = useState<PageId>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [apiOnline, setApiOnline] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [analytics, setAnalytics] = useState<DashboardAnalytics | null>(null);
  const [tenders, setTenders] = useState<TenderItem[]>([]);
  const [analyses, setAnalyses] = useState<TenderAnalysisItem[]>([]);
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [documents, setDocuments] = useState<CompanyDocumentItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [settings, setSettings] = useState<PublicSettings | null>(null);

  const loadApiState = useCallback(async () => {
    setIsRefreshing(true);
    const controller = new AbortController();

    const [
      healthRes,
      summaryRes,
      analyticsRes,
      tendersRes,
      analysesRes,
      appsRes,
      docsRes,
      notifRes,
      settingsRes,
    ] = await Promise.all([
      apiClient.getHealth(controller.signal),
      apiClient.getDashboardSummary(controller.signal),
      apiClient.getDashboardAnalytics(controller.signal),
      apiClient.getTenders(undefined, controller.signal),
      apiClient.getAnalyses(controller.signal),
      apiClient.getApplications(controller.signal),
      apiClient.getDocuments(controller.signal),
      apiClient.getNotifications(controller.signal),
      apiClient.getSettings(controller.signal),
    ]);

    if (healthRes.ok && healthRes.data) {
      setApiOnline(true);
      setApiError(null);
      setHealth(healthRes.data);
    } else {
      setApiOnline(false);
      setApiError(healthRes.error ?? "Backend FastAPI inaccessible.");
      setHealth(null);
    }

    setSummary(summaryRes.ok ? summaryRes.data : null);
    setAnalytics(analyticsRes.ok ? analyticsRes.data : null);
    setTenders(tendersRes.ok && tendersRes.data ? tendersRes.data.items : []);
    setAnalyses(analysesRes.ok && analysesRes.data ? analysesRes.data : []);
    setApplications(appsRes.ok && appsRes.data ? appsRes.data.items : []);
    setDocuments(docsRes.ok && docsRes.data ? docsRes.data.items : []);
    setNotifications(notifRes.ok && notifRes.data ? notifRes.data.items : []);
    setSettings(settingsRes.ok ? settingsRes.data : null);

    setIsRefreshing(false);
  }, []);

  useEffect(() => {
    void loadApiState();
  }, [loadApiState]);

  const handleMarkAllRead = async () => {
    await apiClient.markAllNotificationsRead();
    await loadApiState();
  };

  const dbReady = Boolean(apiOnline && health?.database_connected);
  const currentMeta = PAGE_METADATA[activePage];

  const renderPage = () => {
    switch (activePage) {
      case "dashboard":
        return (
          <DashboardPage
            summary={summary}
            analytics={analytics}
            health={health}
            apiOnline={apiOnline}
            onNavigate={setActivePage}
          />
        );
      case "tenders":
        return (
          <TendersPage
            tenders={tenders}
            apiOnline={apiOnline}
            dbReady={dbReady}
            onDataChanged={loadApiState}
          />
        );
      case "search":
        return (
          <SearchPage
            apiOnline={apiOnline}
            dbReady={dbReady}
            onDataChanged={loadApiState}
          />
        );
      case "analysis":
        return (
          <AnalysisPage
            health={health}
            tenders={tenders}
            analyses={analyses}
            apiOnline={apiOnline}
            dbReady={dbReady}
            onDataChanged={loadApiState}
          />
        );
      case "applications":
        return (
          <ApplicationsPage
            applications={applications}
            tenders={tenders}
            apiOnline={apiOnline}
            dbReady={dbReady}
            onDataChanged={loadApiState}
          />
        );
      case "documents":
        return (
          <DocumentsPage
            documents={documents}
            apiOnline={apiOnline}
            dbReady={dbReady}
            onDataChanged={loadApiState}
          />
        );
      case "assistant":
        return <AssistantPage health={health} tenders={tenders} apiOnline={apiOnline} />;
      case "settings":
        return (
          <SettingsPage
            health={health}
            settings={settings}
            apiOnline={apiOnline}
            apiError={apiError}
            onRefresh={() => void loadApiState()}
          />
        );
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        apiOnline={apiOnline}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          title={currentMeta.title}
          subtitle={currentMeta.subtitle}
          apiOnline={apiOnline}
          isRefreshing={isRefreshing}
          notifications={notifications}
          onRefresh={() => void loadApiState()}
          onMarkAllRead={() => void handleMarkAllRead()}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{renderPage()}</main>
      </div>
    </div>
  );
}

export default App;
