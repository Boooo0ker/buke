import type {
  ExternalSourceCandidate,
  ResearchGap
} from "@/lib/types/article";

export type ResearchSearchInput = {
  taskId: string;
  sessionId: string;
  query: string;
  gap: ResearchGap;
  maxResults: number;
  preferredDomains?: string[];
  excludedDomains?: string[];
  timeRange?: "day" | "week" | "month" | "year";
  topic?: "general" | "news" | "finance";
};

export type SearchProvider = {
  searchForSources(input: ResearchSearchInput): Promise<ExternalSourceCandidate[]>;
  searchNews?(input: TopicNewsSearchInput): Promise<TavilyNewsResult[]>;
};

export type TavilySearchResult = {
  title: string;
  url: string;
  content: string;
  raw_content?: string;
  score: number;
  published_date?: string;
};

export type TavilySearchResponse = {
  results: TavilySearchResult[];
  answer?: string;
  query: string;
  response_time: number;
};

export type TopicNewsSearchInput = {
  sessionId: string;
  query: string;
  maxResults: number;
  timeWindowHours: number;
};

export type TavilyNewsResult = {
  id: string;
  query: string;
  title: string;
  url: string;
  domain: string;
  publisher: string;
  content: string;
  rawContent: string;
  score: number;
  publishedAt?: string;
  retrievedAt: string;
};
