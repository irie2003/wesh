export type PageId =
  | "dashboard"
  | "tenders"
  | "search"
  | "analysis"
  | "applications"
  | "documents"
  | "assistant"
  | "settings";

export type ModuleState = "ready" | "unconfigured" | "planned";

export type TenderStatus = "detected" | "analyzed" | "qualified" | "archived";
export type ApplicationStatus = "draft" | "in_preparation" | "submitted" | "won" | "lost";

export interface ModuleStatus {
  name: string;
  state: ModuleState;
  detail: string;
}

export interface HealthResponse {
  status: string;
  app_name: string;
  environment: string;
  database_connected: boolean;
  llm_configured: boolean;
  llm_model: string;
  timestamp: string;
  modules: ModuleStatus[];
}

export interface DashboardSummary {
  total_tenders: number;
  analyzed_tenders: number;
  active_applications: number;
  upcoming_deadlines: number;
  company_documents_count: number;
  unread_notifications_count: number;
  matched_tenders_count: number;
  data_source: string;
}

export interface MonthlyStatPoint {
  month: string;
  detected: number;
  analyzed: number;
}

export interface SectorStatPoint {
  category: string;
  count: number;
}

export interface DashboardAnalytics {
  monthly_series: MonthlyStatPoint[];
  sector_series: SectorStatPoint[];
  recent_tenders: TenderItem[];
  recommended_tenders: TenderItem[];
  upcoming_deadlines: TenderItem[];
  data_source: string;
}

export interface ExtractedDeadline {
  label: string;
  date_text: string;
}

export interface TenderAnalysisItem {
  id: number;
  tender_id: number;
  tender_title: string;
  tender_organization: string;
  tender_sector: string;
  relevance_score: number | null;
  summary: string | null;
  key_requirements: string[];
  eligibility_conditions: string[];
  extracted_deadlines: ExtractedDeadline[];
  risks_and_alerts: string[];
  model_used: string | null;
  extraction_method: string | null;
  analyzed_at: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantChatResponse {
  reply: string;
  model_used: string;
  tender_id: number | null;
  context_used: boolean;
}

export interface TenderItem {
  id: number;
  reference: string | null;
  title: string;
  organization: string;
  sector: string;
  country: string;
  city: string | null;
  source_name: string | null;
  source_url: string | null;
  description: string | null;
  estimated_budget: string | null;
  published_at: string | null;
  deadline_at: string | null;
  status: TenderStatus;
  relevance_score?: number | null;
  match_score?: number | null;
  match_reasons?: string[];
  created_at: string;
  updated_at: string;
}

export interface TenderCreatePayload {
  reference?: string | null;
  title: string;
  organization: string;
  sector: string;
  country?: string;
  city?: string | null;
  source_name?: string | null;
  source_url?: string | null;
  description?: string | null;
  estimated_budget?: string | null;
  deadline_at?: string | null;
  status?: TenderStatus;
}

export interface TenderSearchParams {
  q?: string;
  status?: TenderStatus;
  sector?: string;
  country?: string;
  skip?: number;
  limit?: number;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface ApplicationItem {
  id: number;
  tender_id: number;
  tender_title: string;
  tender_organization: string;
  status: ApplicationStatus;
  checklist: ChecklistItem[];
  notes: string | null;
  submission_deadline: string | null;
  submitted_at: string | null;
  owner_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApplicationCreatePayload {
  tender_id: number;
  status?: ApplicationStatus;
  notes?: string | null;
  owner_name?: string | null;
}

export interface CompanyDocumentItem {
  id: number;
  title: string;
  category: string;
  filename: string;
  expires_at: string | null;
  uploaded_at: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  level: string;
  kind: string;
  tender_id: number | null;
  is_read: boolean;
  created_at: string;
}

export interface PublicSettings {
  app_name: string;
  environment: string;
  llm_model: string;
  llm_configured: boolean;
  llm_base_url: string;
  country_scope: string;
  sector_scope: string;
  collector_enabled?: boolean;
  collector_interval_minutes?: number;
  notification_scan_enabled?: boolean;
  notification_scan_interval_minutes?: number;
}

export interface CompanyProfile {
  id: number;
  company_name: string;
  activities: string;
  keywords: string[];
  sectors: string[];
  cities: string[];
  excluded_keywords: string[];
  min_match_score: number;
  created_at: string;
  updated_at: string;
}

export interface CompanyProfilePayload {
  company_name?: string;
  activities?: string;
  keywords?: string[];
  sectors?: string[];
  cities?: string[];
  excluded_keywords?: string[];
  min_match_score?: number;
}

export interface MatchRunResponse {
  scanned: number;
  updated: number;
  matched: number;
  min_match_score: number;
}

export interface ApiListResponse<T> {
  items: T[];
  total: number;
  status?: string;
  message?: string;
}

export type CollectorSourceType = "html" | "rss";

export interface CollectorSource {
  id: number;
  name: string;
  url: string;
  source_type: CollectorSourceType;
  item_selector: string | null;
  title_selector: string | null;
  link_selector: string | null;
  reference_selector: string | null;
  organization_selector: string | null;
  published_selector: string | null;
  deadline_selector: string | null;
  default_sector: string;
  default_country: string;
  default_city: string | null;
  filter_keywords: string | null;
  active: boolean;
  last_run_at: string | null;
  last_status: string | null;
  last_message: string | null;
  last_created_count: number;
  created_at: string;
  updated_at: string;
}

export interface CollectorSourcePayload {
  name: string;
  url: string;
  source_type: CollectorSourceType;
  item_selector?: string | null;
  title_selector?: string | null;
  link_selector?: string | null;
  reference_selector?: string | null;
  organization_selector?: string | null;
  published_selector?: string | null;
  deadline_selector?: string | null;
  default_sector?: string;
  default_country?: string;
  default_city?: string | null;
  filter_keywords?: string | null;
  active?: boolean;
}

export interface CollectorSourceListResponse {
  items: CollectorSource[];
  total: number;
  active_sources: number;
  playwright_installed: boolean;
  browser_installed: boolean;
  status: string;
  message: string | null;
}

export interface CollectorSourceResult {
  source_id: number;
  source_name: string;
  fetched: number;
  created: number;
  skipped: number;
  expired?: number;
  filtered?: number;
  status: "success" | "partial" | "error";
  message: string | null;
}

export interface CollectorRunResponse {
  results: CollectorSourceResult[];
  total_fetched: number;
  total_created: number;
  total_skipped: number;
  total_expired?: number;
  total_filtered?: number;
  status: string;
  message: string | null;
}

export interface DeadlineScanResponse {
  scanned: number;
  created: number;
  skipped: number;
  horizon_days: number;
}
