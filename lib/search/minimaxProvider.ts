import type {
  ExternalSourceCandidate,
  ExternalSourceType,
  SourceReliabilityTier
} from "@/lib/types/article";
import {
  getEnvLlmSettings,
  readRuntimeLlmSettings,
  type RuntimeLlmSettings
} from "@/lib/llm/runtimeSettings";
import { classifySource } from "@/lib/research/sourcePolicy";
import { isWithinTimeWindow, parseSearchResultDate } from "@/lib/utils/dateParsing";
import type {
  SearchProvider,
  ResearchSearchInput,
  TopicNewsSearchInput,
  TavilyNewsResult
} from "./types";

const DEFAULT_MINIMAX_API_HOST = "https://api.minimaxi.com";
const MAX_CONTENT_LENGTH = 5000;
const missingKeyValues = new Set([
  "",
  "MiniMax_API_Key",
  "your_minimax_api_key_here",
  "your_minimax_token_plan_key_here",
  "your_llm_api_key_here"
]);

type MiniMaxOrganicResult = {
  title?: string;
  link?: string;
  url?: string;
  snippet?: string;
  content?: string;
  raw_content?: string;
  date?: string;
  published_date?: string;
};

type MiniMaxSearchResponse = {
  organic?: MiniMaxOrganicResult[];
  results?: MiniMaxOrganicResult[];
  related_searches?: { query?: string }[];
  related_queries?: { query?: string }[];
  base_resp?: {
    status_code?: number;
    status_msg?: string;
  };
};

type TokenPlanSearchConfig = {
  apiKey: string;
  apiHost: string;
  baseURL: string;
  model: string;
  providerLabel: string;
  mode: "direct_search" | "mimo_web_search";
};

type MimoWebSearchAnnotation = {
  type?: string;
  url?: string;
  title?: string;
  summary?: string;
  site_name?: string;
  publish_time?: string;
};

type MimoWebSearchResponse = {
  choices?: {
    message?: {
      content?: string;
      annotations?: MimoWebSearchAnnotation[];
    };
  }[];
};

export function createMiniMaxSearchProvider(): SearchProvider {
  return {
    async searchForSources(input: ResearchSearchInput): Promise<ExternalSourceCandidate[]> {
      const results = await searchAcrossQueries({
        queries: buildSourceQueries(input.query, input.preferredDomains),
        maxResults: input.maxResults
      });
      const now = new Date().toISOString();

      return results.map((result, index) => {
        const url = result.link ?? "";
        const domain = extractDomain(url);
        const content = getResultContent(result);
        const publishedAt = parseSearchResultDate(
          result.date ?? result.published_date
        );
        const { sourceType, reliabilityTier, reliabilityReason } = classifySource(
          domain,
          result.title ?? "",
          content
        );

        return {
          id: buildCandidateId(input.sessionId, input.gap.id, url, index),
          researchSessionId: input.sessionId,
          taskId: input.taskId,
          gapId: input.gap.id,
          title: result.title || url || "MiniMax 搜索结果",
          publisher: extractPublisher(domain),
          url,
          publishedAt,
          retrievedAt: now,
          domain,
          sourceType: sourceType as ExternalSourceType,
          reliabilityTier: reliabilityTier as SourceReliabilityTier,
          reliabilityReason,
          rawContent: truncateContent(content, MAX_CONTENT_LENGTH),
          evidenceSnippets: extractEvidenceSnippets(content, input.gap.description),
          supportedGapIds: [input.gap.id],
          recommendedForAdoption:
            reliabilityTier === "A_primary_official" ||
            reliabilityTier === "B_authoritative_secondary",
          adopted: false,
          externalRetrievalStatus: content ? "retrieved" : "content_unavailable"
        };
      });
    },

    async searchNews(input: TopicNewsSearchInput): Promise<TavilyNewsResult[]> {
      const results = await searchAcrossQueries({
        queries: [input.query],
        maxResults: input.maxResults
      });
      const now = new Date().toISOString();

      return results
        .map((result, index) => {
          const url = result.link ?? "";
          const domain = extractDomain(url);
          const content = getResultContent(result);
          const publishedAt = parseSearchResultDate(
            result.date ?? result.published_date
          );

          return {
            id: `topic-source-${input.sessionId}-${hashText(`${url}-${index}`)}`,
            query: input.query,
            title: result.title || url || "MiniMax 搜索结果",
            url,
            domain,
            publisher: extractPublisher(domain),
            content,
            rawContent: truncateContent(content, MAX_CONTENT_LENGTH),
            score: 1,
            publishedAt,
            retrievedAt: now
          };
        })
        .filter((result) =>
          isWithinTimeWindow(result.publishedAt, input.timeWindowHours)
        );
    }
  };
}

async function searchMiniMax({
  query,
  maxResults
}: {
  query: string;
  maxResults: number;
}): Promise<MiniMaxOrganicResult[]> {
  const searchConfig = await getTokenPlanSearchConfig();

  if (missingKeyValues.has(searchConfig.apiKey.trim())) {
    throw new Error(
      "未配置 Token Plan Search API Key。请先在设置页配置写作模型 Key，或在 .env.local 中配置 MINIMAX_CODE_PLAN_KEY。"
    );
  }

  if (searchConfig.mode === "mimo_web_search") {
    return searchMimoWebSearch({ query, maxResults, searchConfig });
  }

  const response = await fetch(`${searchConfig.apiHost}/v1/coding_plan/search`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${searchConfig.apiKey}`,
      "MM-API-Source": "Minimax-MCP",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      // The MCP tool exposes `query`; the direct coding_plan/search endpoint
      // currently accepts `q`.
      q: query,
      count: Math.min(Math.max(maxResults, 1), 10)
    })
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(
      `${searchConfig.providerLabel} 搜索请求失败: ${response.status} ${errorText}`
    );
  }

  const data = (await response.json()) as MiniMaxSearchResponse;
  const statusCode = data.base_resp?.status_code;

  if (typeof statusCode === "number" && statusCode !== 0) {
    throw new Error(
      `${searchConfig.providerLabel} 搜索返回错误: ${statusCode} ${data.base_resp?.status_msg ?? ""}`
    );
  }

  return normalizeMiniMaxResults(data)
    .filter((result) => result.link || result.title || getResultContent(result))
    .slice(0, maxResults);
}

async function getTokenPlanSearchConfig(): Promise<TokenPlanSearchConfig> {
  const runtimeSettings = await readRuntimeLlmSettings();
  const envSettings = getEnvLlmSettings();
  const dedicatedSearchKey = getDedicatedSearchApiKey();
  const baseURL =
    runtimeSettings.baseURL ||
    envSettings.baseURL ||
    process.env.MINIMAX_SEARCH_API_HOST ||
    process.env.MINIMAX_API_HOST ||
    DEFAULT_MINIMAX_API_HOST;
  const model =
    runtimeSettings.model ||
    runtimeSettings.topicEvaluatorModel ||
    envSettings.model ||
    envSettings.topicEvaluatorModel ||
    "mimo-v2.5";

  return {
    apiKey: dedicatedSearchKey || runtimeSettings.apiKey || envSettings.apiKey || "",
    apiHost: resolveSearchApiHost({
      hasDedicatedSearchKey: Boolean(dedicatedSearchKey),
      runtimeSettings,
      envSettings
    }),
    baseURL: normalizeBaseURL(baseURL),
    model,
    providerLabel: inferProviderLabel(baseURL, runtimeSettings, envSettings),
    mode:
      !dedicatedSearchKey && isMimoBaseURL(baseURL)
        ? "mimo_web_search"
        : "direct_search"
  };
}

function getDedicatedSearchApiKey(): string {
  return (
    process.env.MINIMAX_CODE_PLAN_KEY ||
    process.env.MINIMAX_CODING_API_KEY ||
    process.env.MINIMAX_OAUTH_TOKEN ||
    ""
  );
}

function resolveSearchApiHost({
  hasDedicatedSearchKey,
  runtimeSettings,
  envSettings
}: {
  hasDedicatedSearchKey: boolean;
  runtimeSettings: RuntimeLlmSettings;
  envSettings: RuntimeLlmSettings;
}): string {
  if (hasDedicatedSearchKey) {
    return normalizeApiHost(
      process.env.MINIMAX_SEARCH_API_HOST ||
        process.env.MINIMAX_API_HOST ||
        runtimeSettings.baseURL ||
        envSettings.baseURL
    );
  }

  return normalizeApiHost(
    runtimeSettings.baseURL ||
      envSettings.baseURL ||
      process.env.MINIMAX_SEARCH_API_HOST ||
      process.env.MINIMAX_API_HOST
  );
}

async function searchMimoWebSearch({
  query,
  maxResults,
  searchConfig
}: {
  query: string;
  maxResults: number;
  searchConfig: TokenPlanSearchConfig;
}): Promise<MiniMaxOrganicResult[]> {
  const response = await fetch(`${searchConfig.baseURL}/chat/completions`, {
    method: "POST",
    headers: {
      "api-key": searchConfig.apiKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: searchConfig.model,
      messages: [
        {
          role: "user",
          content: `请联网搜索并返回与这个查询最相关的新闻来源：${query}`
        }
      ],
      tools: [
        {
          type: "web_search",
          max_keyword: 1,
          force_search: true,
          limit: Math.min(Math.max(maxResults, 1), 10)
        }
      ],
      tool_choice: "auto",
      max_completion_tokens: 1024,
      temperature: 0.2,
      top_p: 0.95,
      stream: false,
      thinking: {
        type: "disabled"
      }
    })
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    const pluginHint = errorText.includes("webSearchEnabled is false")
      ? "。MiMo Web Search 插件尚未启用，请到 MiMo 控制台的 Plugin Management 开启 Web Search Plugin，开启后可能有约 5 分钟缓存延迟。"
      : "";
    throw new Error(
      `${searchConfig.providerLabel} Web Search 请求失败: ${response.status} ${errorText}${pluginHint}`
    );
  }

  const data = (await response.json()) as MimoWebSearchResponse;
  const annotations = data.choices?.[0]?.message?.annotations ?? [];
  const results = annotations
    .filter((annotation) => annotation.url || annotation.title || annotation.summary)
    .map((annotation) => ({
      title: annotation.title,
      link: annotation.url,
      snippet: annotation.summary,
      content: annotation.summary,
      raw_content: annotation.summary,
      published_date: annotation.publish_time
    }));

  if (results.length > 0) {
    return results.slice(0, maxResults);
  }

  const content = data.choices?.[0]?.message?.content ?? "";
  if (!content.trim()) {
    return [];
  }

  return [
    {
      title: `${searchConfig.providerLabel} Web Search 摘要`,
      snippet: content,
      content,
      raw_content: content
    }
  ];
}

function normalizeBaseURL(value: string): string {
  return value.replace(/\/+$/, "");
}

function isMimoBaseURL(value: string): boolean {
  return value.toLowerCase().includes("xiaomimimo.com");
}

function inferProviderLabel(
  baseURL: string,
  runtimeSettings: RuntimeLlmSettings,
  envSettings: RuntimeLlmSettings
): string {
  if (isMimoBaseURL(baseURL)) {
    return "MiMo";
  }

  return runtimeSettings.provider || envSettings.provider || "Token Plan";
}

function normalizeMiniMaxResults(
  data: MiniMaxSearchResponse
): MiniMaxOrganicResult[] {
  return (data.organic ?? data.results ?? []).map((result) => ({
    ...result,
    link: result.link ?? result.url
  }));
}

function getResultContent(result: MiniMaxOrganicResult): string {
  return result.raw_content ?? result.content ?? result.snippet ?? "";
}

async function searchAcrossQueries({
  queries,
  maxResults
}: {
  queries: string[];
  maxResults: number;
}): Promise<MiniMaxOrganicResult[]> {
  const seen = new Set<string>();
  const merged: MiniMaxOrganicResult[] = [];

  for (const query of queries) {
    const results = await searchMiniMax({ query, maxResults });
    for (const result of results) {
      const key = result.link || `${result.title}-${result.snippet}`;
      if (!key || seen.has(key)) {
        continue;
      }
      seen.add(key);
      merged.push(result);
      if (merged.length >= maxResults) {
        return merged;
      }
    }
  }

  return merged;
}

function buildSourceQueries(query: string, preferredDomains?: string[]): string[] {
  if (!preferredDomains?.length) {
    return [query];
  }

  const domainGroups = chunk(preferredDomains, 4).slice(0, 3);
  return [
    ...domainGroups.map(
      (domains) => `${query} (${domains.map((domain) => `site:${domain}`).join(" OR ")})`
    ),
    query
  ];
}

function normalizeApiHost(value?: string): string {
  const host = (value || DEFAULT_MINIMAX_API_HOST).replace(/\/+$/, "");
  return host.endsWith("/v1") ? host.slice(0, -3) : host;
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

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}
