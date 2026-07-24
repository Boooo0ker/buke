import type {
  ExternalSourceCandidate,
  ExternalSourceType,
  SourceReliabilityTier
} from "@/lib/types/article";
import {
  getEnvLlmSettings,
  readRuntimeLlmSettings
} from "@/lib/llm/runtimeSettings";
import { classifySource } from "@/lib/research/sourcePolicy";
import { parseSearchResultDate } from "@/lib/utils/dateParsing";
import type {
  ResearchSearchInput,
  SearchProvider,
  TavilyNewsResult,
  TopicNewsSearchInput
} from "./types";

const DEFAULT_DEEPSEEK_BASE_URL = "https://api.deepseek.com";
const DEFAULT_DEEPSEEK_MODEL = "deepseek-v4-flash";
const DEFAULT_DEEPSEEK_SEARCH_TIMEOUT_MS = 22_000;
const MAX_CONTENT_LENGTH = 5000;
const missingKeyValues = new Set([
  "",
  "your_llm_api_key_here",
  "your_deepseek_api_key_here"
]);

type DeepSeekSearchItem = {
  title?: string;
  url?: string;
  link?: string;
  snippet?: string;
  summary?: string;
  content?: string;
  publishedAt?: string;
  published_date?: string;
  date?: string;
};

type DeepSeekSearchJson = {
  results?: DeepSeekSearchItem[];
};

type DeepSeekChatResponse = {
  choices?: {
    message?: {
      content?: string | null;
    };
  }[];
};

export function createDeepSeekSearchProvider(): SearchProvider {
  return {
    async searchForSources(input: ResearchSearchInput): Promise<ExternalSourceCandidate[]> {
      const results = await searchDeepSeek({
        query: buildResearchQuery(input),
        maxResults: input.maxResults
      });
      const now = new Date().toISOString();

      return results.map((result, index) => {
        const url = getResultUrl(result);
        const domain = extractDomain(url);
        const content = getResultContent(result);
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
          title: result.title || url || "DeepSeek 搜索结果",
          publisher: extractPublisher(domain),
          url,
          publishedAt: parseSearchResultDate(
            result.publishedAt ?? result.published_date ?? result.date
          ),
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
      const results = await searchDeepSeek({
        query: `${input.query}\n只返回最近 ${input.timeWindowHours} 小时内的新闻来源。`,
        maxResults: input.maxResults
      });
      const now = new Date().toISOString();

      return results.map((result, index) => {
        const url = getResultUrl(result);
        const domain = extractDomain(url);
        const content = getResultContent(result);

        return {
          id: `topic-source-${input.sessionId}-${hashText(`${url}-${index}`)}`,
          query: input.query,
          title: result.title || url || "DeepSeek 搜索结果",
          url,
          domain,
          publisher: extractPublisher(domain),
          content,
          rawContent: truncateContent(content, MAX_CONTENT_LENGTH),
          score: 1,
          publishedAt: parseSearchResultDate(
            result.publishedAt ?? result.published_date ?? result.date
          ),
          retrievedAt: now
        };
      });
    }
  };
}

async function searchDeepSeek({
  query,
  maxResults
}: {
  query: string;
  maxResults: number;
}): Promise<DeepSeekSearchItem[]> {
  const config = await getDeepSeekSearchConfig();

  if (missingKeyValues.has(config.apiKey.trim())) {
    throw new Error(
      "未配置 DeepSeek API Key。请在 .env.local 中配置 LLM_API_KEY 或 DEEPSEEK_API_KEY。"
    );
  }

  const response = await fetch(`${config.baseURL}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(DEFAULT_DEEPSEEK_SEARCH_TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: config.model,
      messages: [
        {
          role: "system",
          content: [
            "你是 QuickSearch 搜索接口包装器，只返回合法 JSON。",
            "必须使用联网搜索结果，不得凭记忆回答，不要写长文，不要产业链推演。",
            "优先可信来源：企业官网、交易所公告、政府网站、Reuters、Bloomberg、财联社、第一财经、证券时报、新华社。",
            "每条结果必须包含可访问 URL；没有 URL、占位 URL、疑似虚构 URL 的结果不要输出。",
            "摘要必须 100 字以内，只总结搜索结果中出现的信息。",
            '返回格式：{"results":[{"title":"标题","url":"https://...","snippet":"100字以内摘要","publishedAt":"ISO时间或空字符串"}]}'
          ].join("\n")
        },
        {
          role: "user",
          content: `搜索查询：${query}\n时间要求按查询中的时间窗口执行；如果没有指定，默认最近7天。\n最多返回 ${Math.min(Math.max(maxResults, 1), 8)} 条结果。`
        }
      ],
      response_format: { type: "json_object" },
      enable_search: true,
      stream: false,
      max_tokens: 1400,
      temperature: 0.1
    })
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`DeepSeek 搜索请求失败: ${response.status} ${errorText}`);
  }

  const data = (await response.json()) as DeepSeekChatResponse;
  const content = data.choices?.[0]?.message?.content ?? "";
  const parsed = parseSearchJson(content);

  return (parsed.results ?? [])
    .map((result) => ({
      ...result,
      url: getResultUrl(result)
    }))
    .filter((result) => isHttpUrl(getResultUrl(result)) && !isPlaceholderUrl(getResultUrl(result)))
    .slice(0, maxResults);
}

async function getDeepSeekSearchConfig() {
  const runtimeSettings = await readRuntimeLlmSettings();
  const envSettings = getEnvLlmSettings();

  return {
    apiKey:
      process.env.DEEPSEEK_API_KEY ||
      runtimeSettings.apiKey ||
      envSettings.apiKey ||
      "",
    baseURL: normalizeBaseURL(
      process.env.DEEPSEEK_BASE_URL ||
        runtimeSettings.baseURL ||
        envSettings.baseURL ||
        DEFAULT_DEEPSEEK_BASE_URL
    ),
    model:
      process.env.DEEPSEEK_MODEL ||
      runtimeSettings.model ||
      envSettings.model ||
      DEFAULT_DEEPSEEK_MODEL
  };
}

function parseSearchJson(content: string): DeepSeekSearchJson {
  try {
    return JSON.parse(extractJsonObject(content));
  } catch {
    const fallbackResults = parseLooseSearchResults(content);
    if (fallbackResults.length > 0) {
      return { results: fallbackResults };
    }
    throw new Error("DeepSeek 搜索返回内容无法解析为 JSON，请重试。");
  }
}

function extractJsonObject(content: string): string {
  const trimmed = content
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    return "";
  }

  return trimmed.slice(start, end + 1);
}

function buildResearchQuery(input: ResearchSearchInput): string {
  const preferredDomains = input.preferredDomains?.length
    ? `\n优先搜索这些域名：${input.preferredDomains.join(", ")}`
    : "";

  return `${input.query}\n研究缺口：${input.gap.description}${preferredDomains}`;
}

function normalizeBaseURL(value: string): string {
  return value.replace(/\/+$/, "");
}

function getResultUrl(result: DeepSeekSearchItem): string {
  return result.url ?? result.link ?? "";
}

function getResultContent(result: DeepSeekSearchItem): string {
  return result.content ?? result.summary ?? result.snippet ?? "";
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

function isPlaceholderUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes("example.") ||
    lower.includes("placeholder") ||
    lower.includes("xxxx") ||
    lower.includes("dummy") ||
    /(?:^|[\/_-])(?:123456|000000|abcdef)(?:\.|[\/_-]|$)/.test(lower)
  );
}

function parseLooseSearchResults(content: string): DeepSeekSearchItem[] {
  const urls = Array.from(content.matchAll(/https?:\/\/[^\s"'<>）)]+/g))
    .map((match) => match[0])
    .filter((url) => isHttpUrl(url) && !isPlaceholderUrl(url));

  return urls.slice(0, 8).map((url, index) => ({
    title: `DeepSeek 搜索结果 ${index + 1}`,
    url,
    snippet: content.slice(0, 180),
    publishedAt: ""
  }));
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
  return `${content.slice(0, maxLength)}...`;
}

function extractEvidenceSnippets(content: string, gapDescription: string): string[] {
  const sentences = content
    .split(/[.。!！?？]/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 20 && sentence.length < 300);

  const keywords = gapDescription
    .split(/[,，、\s]+/)
    .filter((keyword) => keyword.length > 1);

  return sentences
    .filter((sentence) => keywords.some((keyword) => sentence.includes(keyword)))
    .slice(0, 3);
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
