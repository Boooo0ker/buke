import type {
  ExternalSourceCandidate,
  ExternalSourceType,
  SourceReliabilityTier
} from "@/lib/types/article";
import { classifySource } from "@/lib/research/sourcePolicy";
import { parseSearchResultDate } from "@/lib/utils/dateParsing";
import type {
  SearchProvider,
  ResearchSearchInput,
  TavilyNewsResult,
  TavilySearchResponse,
  TopicNewsSearchInput
} from "./types";

const TAVILY_API_URL = "https://api.tavily.com/search";
const MAX_CONTENT_LENGTH = 5000;

export function createTavilyProvider(): SearchProvider {
  return {
    async searchForSources(input: ResearchSearchInput): Promise<ExternalSourceCandidate[]> {
      const apiKey = process.env.TAVILY_API_KEY;

      if (!apiKey || apiKey === "your_tavily_api_key_here") {
        throw new Error(
          "未配置 TAVILY_API_KEY，请先配置联网搜索服务。"
        );
      }

      const topic = input.topic ?? inferTopic(input.gap.category);
      const timeRange = input.timeRange ?? inferTimeRange(input.gap.importance);

      const requestBody = {
        api_key: apiKey,
        query: input.query,
        max_results: input.maxResults,
        include_raw_content: "text",
        include_answer: false,
        include_domains: input.preferredDomains?.slice(0, 20),
        topic,
        days: timeRange === "day" ? 1 : timeRange === "week" ? 7 : timeRange === "month" ? 30 : 365
      };

      const response = await fetch(TAVILY_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        throw new Error(
          `Tavily API 请求失败: ${response.status} ${errorText}`
        );
      }

      const data = (await response.json()) as TavilySearchResponse;
      const now = new Date().toISOString();

      return data.results.map((result, index) => {
        const domain = extractDomain(result.url);
        const sourceContent = result.raw_content ?? result.content;
        const { sourceType, reliabilityTier, reliabilityReason } = classifySource(
          domain,
          result.title,
          sourceContent
        );

        return {
          id: buildCandidateId(input.sessionId, input.gap.id, result.url, index),
          researchSessionId: input.sessionId,
          taskId: input.taskId,
          gapId: input.gap.id,
          title: result.title,
          publisher: extractPublisher(domain),
          url: result.url,
          publishedAt: parseSearchResultDate(result.published_date),
          retrievedAt: now,
          domain,
          sourceType: sourceType as ExternalSourceType,
          reliabilityTier: reliabilityTier as SourceReliabilityTier,
          reliabilityReason,
          rawContent: truncateContent(sourceContent, MAX_CONTENT_LENGTH),
          evidenceSnippets: extractEvidenceSnippets(sourceContent, input.gap.description),
          supportedGapIds: [input.gap.id],
          recommendedForAdoption: reliabilityTier === "A_primary_official" || reliabilityTier === "B_authoritative_secondary",
          adopted: false,
          externalRetrievalStatus: result.raw_content ? "retrieved" : "content_unavailable"
        };
      });
    },

    async searchNews(input: TopicNewsSearchInput): Promise<TavilyNewsResult[]> {
      const apiKey = process.env.TAVILY_API_KEY;

      if (!apiKey || apiKey === "your_tavily_api_key_here") {
        throw new Error("未配置 TAVILY_API_KEY，请先配置联网搜索服务。");
      }

      const requestBody = {
        api_key: apiKey,
        query: input.query,
        max_results: input.maxResults,
        include_raw_content: "text",
        include_answer: false,
        topic: "news",
        days: Math.max(1, Math.ceil(input.timeWindowHours / 24))
      };

      const response = await fetch(TAVILY_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        throw new Error(`Tavily API 请求失败: ${response.status} ${errorText}`);
      }

      const data = (await response.json()) as TavilySearchResponse;
      const now = new Date().toISOString();

      return data.results.map((result, index) => {
        const domain = extractDomain(result.url);
        return {
          id: `topic-source-${input.sessionId}-${hashText(`${result.url}-${index}`)}`,
          query: input.query,
          title: result.title,
          url: result.url,
          domain,
          publisher: extractPublisher(domain),
          content: result.content,
          rawContent: truncateContent(
            result.raw_content ?? result.content,
            MAX_CONTENT_LENGTH
          ),
          score: result.score,
          publishedAt: parseSearchResultDate(result.published_date),
          retrievedAt: now
        };
      });
    }
  };
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "unknown";
  }
}

function extractPublisher(domain: string): string {
  const parts = domain.split(".");
  if (parts.length >= 2) {
    return parts[parts.length - 2];
  }
  return domain;
}

function truncateContent(content: string, maxLength: number): string {
  if (content.length <= maxLength) {
    return content;
  }
  return content.slice(0, maxLength) + "...";
}

function extractEvidenceSnippets(content: string, gapDescription: string): string[] {
  const sentences = content
    .split(/[.。!！?？]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20 && s.length < 300);

  const keywords = gapDescription
    .split(/[,，、\s]+/)
    .filter((k) => k.length > 1);

  const relevant = sentences.filter((sentence) =>
    keywords.some((keyword) => sentence.includes(keyword))
  );

  return relevant.slice(0, 3);
}

function buildCandidateId(
  sessionId: string,
  gapId: string,
  url: string,
  index: number
): string {
  return `candidate-${sessionId}-${gapId}-${hashText(`${url}-${index}`)}`;
}

function hashText(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function inferTopic(category: string): "general" | "news" | "finance" {
  if (
    category === "missing_financial_source" ||
    category === "missing_company_confirmation"
  ) {
    return "finance";
  }
  if (
    category === "missing_original_source" ||
    category === "missing_publish_time"
  ) {
    return "news";
  }
  return "general";
}

function inferTimeRange(importance: string): "day" | "week" | "month" | "year" {
  if (importance === "core") {
    return "month";
  }
  if (importance === "supporting") {
    return "year";
  }
  return "year";
}
