export type Language = 'es' | 'en' | 'zh' | 'ja' | 'fil' | 'hi' | 'ms';

export interface SourceCitation {
  url: string;
  title?: string;
}

export interface Translation {
  title: string;
  subtitle: string;
  dashboard: string;
  platforms: string;
  adAnalyzer: string;
  history: string;
  settings: string;
  analyze: string;
  processing: string;
  results: string;
  targetUrl: string;
  save: string;
  clearHistory: string;
  darkMode: string;
  lightMode: string;
  footerRights: string;
  footerCredits: string;
  prompts: {
    indexing: string;
    ghosts: string;
    adsense: string;
    seo: string;
    content: string;
    speed: string;
  };
  promptDescriptions: {
    indexing: string;
    ghosts: string;
    adsense: string;
    seo: string;
    content: string;
    speed: string;
  };
}

export interface HistoryItem {
  id: string;
  timestamp: number;
  kind?: 'audit' | 'ad-analysis';
  promptTitle: string;
  response: string;
  url: string;
  sources?: SourceCitation[];
  adResult?: AdAnalysisResult;
}

export interface PromptAction {
  id: string;
  titleKey: keyof Translation['prompts'];
  iconName: string;
  systemPrompt: string;
}

export type PlatformTier = 'easy' | 'medium' | 'premium';

export interface AdPlatformProfile {
  id: 'adsense' | 'meta-audience' | 'ezoic' | 'mediavine' | 'raptive' | 'taboola';
  name: string;
  shortName: string;
  aliasNote?: string;
  ecosystem: string;
  tier: PlatformTier;
  tierLabel: string;
  minTraffic: string;
  minTrafficNumeric: number;
  revenueSharePublisher: number; // % for publisher
  revenueShareNote: string;
  rpmLowUsd: number;
  rpmHighUsd: number;
  minPayoutUsd: number;
  paymentCycle: string;
  approvalTime: string;
  uxImpactScore: number; // 1-100 (higher = better user experience / less intrusive)
  cwvScore: number; // 1-100 (higher = lighter Core Web Vitals footprint)
  approvalEaseScore: number; // 1-100 (higher = easier to get approved)
  policyStrictnessScore: number; // 1-100 (higher = stricter compliance enforcement)
  controlScore: number; // 1-100 (higher = more publisher ad control)
  formats: string[];
  strengths: string[];
  weaknesses: string[];
  policies: string[];
  prohibitions: string[];
  userBenefits: string[];
  bestFor: string;
  officialUrl: string;
  accentColor: string;
}

export interface AdAnalysisRequest {
  title: string;
  description: string;
  objective: string;
  audience: string;
  budget: string;
  language: Language;
}

export interface PlatformFitScore {
  platform: string;
  category: string;
  fitScore: number;
  estimatedCtrOrRpm: string;
  reason: string;
  strengths: string[];
  caveats: string[];
}

export interface ActionPlanStep {
  id: string;
  phase: string;
  title: string;
  detail: string;
  kpi: string;
  priority: 'alta' | 'media';
}

export interface MarketBenchmark {
  insight: string;
  metric: string;
  context: string;
}

export interface AdAnalysisResult {
  bestPlatform: string;
  bestPlatformType: 'monetization' | 'advertising' | 'hybrid';
  executiveSummary: string;
  policyRiskLevel: 'low' | 'medium' | 'high';
  policyNotes: string[];
  platformScores: PlatformFitScore[];
  actionPlan: ActionPlanStep[];
  marketBenchmarks: MarketBenchmark[];
  analyzedAt: string;
  inputTitle: string;
  inputDescription: string;
  sources: SourceCitation[];
  grounded?: boolean;
  groundingNote?: string;
}

export interface EnterpriseUpdateItem {
  id: string;
  platform: string;
  category: string;
  title: string;
  impact: 'alto' | 'medio';
  summary: string;
  actionRequired: string;
  date: string;
}

export interface PlatformBenchmarkUpdate {
  platformId: AdPlatformProfile['id'];
  rpmLowUsd: number;
  rpmHighUsd: number;
  marketNote: string;
}

export interface MarketUpdatePayload {
  updatedAt: string;
  summary: string;
  updates: EnterpriseUpdateItem[];
  benchmarkHighlights: PlatformBenchmarkUpdate[];
  sources: SourceCitation[];
  grounded?: boolean;
  groundingNote?: string;
}

export interface AdsTxtEntry {
  lineNumber: number;
  domain: string;
  publisherId: string;
  relationship: 'DIRECT' | 'RESELLER' | 'INVALID';
  certAuthorityId?: string;
  raw: string;
  error?: string;
}

export interface AdsTxtReport {
  checkedUrl: string;
  finalUrl: string;
  checkedAt: string;
  httpStatus: number;
  found: boolean;
  totalLines: number;
  validEntries: number;
  directCount: number;
  resellerCount: number;
  invalidLines: AdsTxtEntry[];
  duplicateCount: number;
  hasGoogleAdSense: boolean;
  googlePublisherIds: string[];
  entries: AdsTxtEntry[];
  recommendations: string[];
}

export interface PageSpeedReport {
  url: string;
  strategy: 'mobile' | 'desktop';
  fetchedAt: string;
  scores: {
    performance: number | null;
    seo: number | null;
    accessibility: number | null;
    bestPractices: number | null;
  };
  metrics: {
    lcp: string;
    cls: string;
    inp: string;
    fcp: string;
    tbt: string;
    speedIndex: string;
  };
  source: 'google-pagespeed-insights-v5';
  opportunities: Array<{
    id: string;
    title: string;
    displayValue?: string;
  }>;
}

export interface ManagedDomain {
  id: string;
  url: string;
  label: string;
  addedAt: string;
  lastAdsTxtStatus?: 'valid' | 'missing' | 'issues';
  lastPerformanceScore?: number | null;
}

export interface GscCsvSummary {
  fileName: string;
  importedAt: string;
  totalRows: number;
  headers: string[];
  totalClicks: number;
  totalImpressions: number;
  avgCtrPercent: number | null;
  avgPosition: number | null;
  topRows: Array<{
    key: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
}