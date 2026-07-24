import type { TimeRangePreset } from "@/lib/utils/dateParsing";

export type TopicCategory =
  | "ai_chip"
  | "memory_hbm"
  | "advanced_packaging"
  | "foundry"
  | "equipment_materials"
  | "eda_ip"
  | "automotive_chip"
  | "fundraising_listing"
  | "earnings_orders"
  | "policy_supply_chain"
  | "other";

export type TopicSourceTier =
  | "A_primary_official"
  | "B_authoritative_original"
  | "C_lead_only"
  | "D_rejected";

export type TopicPlatformSuitability =
  | "wechat_article"
  | "wechat_video"
  | "breaking_news"
  | "business_lead";

export type TopicStatus =
  | "new"
  | "reviewed"
  | "selected"
  | "article_created"
  | "ignored"
  | "expired";

export type TopicSortBy =
  | "score"
  | "publishedAt"
  | "sourceTier"
  | "industryImpact"
  | "businessValue";

export type TopicScanConfig = {
  timeWindowHours: 24 | 48 | 72 | 168 | 720;
  /** 前端时间范围预设，优先级高于 timeWindowHours */
  timeRange?: TimeRangePreset;
  /** 自定义时间起点（仅 timeRange=custom 时使用，北京时间 ISO） */
  startTime?: string;
  /** 自定义时间终点（仅 timeRange=custom 时使用，北京时间 ISO） */
  endTime?: string;
  categories: TopicCategory[];
  maxResultsPerCategory: number;
  includeOfficialPriority: boolean;
  includeAuthoritativeMedia: boolean;
  searchProvider: "auto" | "minimax" | "tavily" | "public_news" | "deepseek";
};

export type TopicSource = {
  id: string;
  title: string;
  publisher: string;
  url: string;
  domain: string;
  publishedAt?: string;
  retrievedAt: string;
  rawContent: string;
  evidenceSnippets: string[];
  sourceType:
    | "company_announcement"
    | "exchange_filing"
    | "government_or_regulator"
    | "standard_body"
    | "financial_report"
    | "industry_institution"
    | "mainstream_media"
    | "professional_media"
    | "aggregator"
    | "unknown";
  sourceTier: TopicSourceTier;
  tierReason: string;
  isPrimarySource: boolean;
  canSupportArticleCreation: boolean;
};

export type TopicScoreBreakdown = {
  timeliness: number;
  industryImpact: number;
  communicationHook: number;
  readerRelevance: number;
  titleAndVideoPotential: number;
  dataCompleteness: number;
  chinaSupplyChainAngle: number;
  businessValue: number;
  totalScore: number;
  scoreReason: string[];
  scoreWarnings: string[];
};

export type TopicCandidate = {
  id: string;
  scanSessionId: string;
  eventClusterKey: string;
  category: TopicCategory;
  status: TopicStatus;
  headline: string;
  eventSummary: string;
  companiesMentioned: string[];
  productsOrTechnologies: string[];
  primarySourceId?: string;
  sources: TopicSource[];
  bestSourceTier: TopicSourceTier;
  publishedAt?: string;
  topicScore: TopicScoreBreakdown;
  recommendedAngle: string;
  proposedTitles: string[];
  platformSuitability: TopicPlatformSuitability[];
  factsAvailable: string[];
  informationGaps: string[];
  riskWarnings: string[];
  relatedArticleTaskId?: string;
  createdAt: string;
  updatedAt: string;
};

export type TopicScanSession = {
  id: string;
  config: TopicScanConfig;
  status: "running" | "completed" | "failed";
  provider: "auto" | "minimax" | "tavily" | "public_news" | "deepseek";
  queryPlan: string[];
  startedAt: string;
  completedAt?: string;
  totalRawResults: number;
  deduplicatedTopicCount: number;
  errorMessage?: string;
};
