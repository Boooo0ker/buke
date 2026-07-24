import type {
  ExternalSourceCandidate,
  ExternalSourceType,
  SourceReliabilityTier
} from "@/lib/types/article";
import { classifySource } from "@/lib/research/sourcePolicy";
import { parseSearchResultDate } from "@/lib/utils/dateParsing";
import type {
  ResearchSearchInput,
  SearchProvider,
  TavilyNewsResult,
  TopicNewsSearchInput
} from "./types";

const GOOGLE_NEWS_RSS_URL = "https://news.google.com/rss/search";
const MAX_CONTENT_LENGTH = 5000;

type PublicNewsItem = {
  title: string;
  url: string;
  publisher: string;
  publishedAt?: string;
  description: string;
  /** 从 <source url="..."> 提取的真实信源域名，用于分级而非去重 */
  sourceDomain: string;
};

export function createPublicNewsProvider(): SearchProvider {
  return {
    async searchForSources(input: ResearchSearchInput): Promise<ExternalSourceCandidate[]> {
      const items = await searchPublicNews(input.query, input.maxResults);
      const now = new Date().toISOString();

      return items.map((item, index) => {
        // 优先用信源域名做分级（来自 <source url>），兜底用链接域名
        const domain = item.sourceDomain || extractDomain(item.url);
        const content = item.description || item.title;
        const { sourceType, reliabilityTier, reliabilityReason } = classifySource(
          domain,
          item.title,
          content
        );

        return {
          id: buildCandidateId(input.sessionId, input.gap.id, item.url, index),
          researchSessionId: input.sessionId,
          taskId: input.taskId,
          gapId: input.gap.id,
          title: item.title,
          publisher: item.publisher || extractPublisher(domain),
          url: item.url,
          publishedAt: item.publishedAt,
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
      const items = await searchPublicNews(
        input.query,
        input.maxResults
      );
      const now = new Date().toISOString();

      return items.map((item, index) => {
        // 优先用信源域名做分级（来自 <source url>），兜底用链接域名
        const domain = item.sourceDomain || extractDomain(item.url);
        const content = item.description || item.title;

        return {
          id: `topic-source-${input.sessionId}-${hashText(`${item.url}-${index}`)}`,
          query: input.query,
          title: item.title,
          url: item.url,
          domain,
          publisher: item.publisher || extractPublisher(domain),
          content,
          rawContent: truncateContent(content, MAX_CONTENT_LENGTH),
          score: 0.7,
          publishedAt: item.publishedAt,
          retrievedAt: now
        };
      });
    }
  };
}

async function searchPublicNews(
  query: string,
  maxResults: number
): Promise<PublicNewsItem[]> {
  const publicQuery = buildPublicNewsQuery(query);
  const url = new URL(GOOGLE_NEWS_RSS_URL);
  url.searchParams.set("q", publicQuery);
  url.searchParams.set("hl", hasChinese(publicQuery) ? "zh-CN" : "en-US");
  url.searchParams.set("gl", hasChinese(publicQuery) ? "CN" : "US");
  url.searchParams.set("ceid", hasChinese(publicQuery) ? "CN:zh-Hans" : "US:en");

  const response = await fetch(url.toString(), {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"
    }
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`公开新闻搜索请求失败: ${response.status} ${errorText}`);
  }

  const xml = await response.text();
  return parseRssItems(xml).slice(0, maxResults);
}

function cleanPublicNewsQuery(query: string): string {
  return query
    // 去除 DeepSeek Prompt 格式的指令片段（非搜索词）
    .replace(/QuickSearch.*/gi, " ")
    .replace(/优先.*$/g, " ")
    .replace(/输出.*$/g, " ")
    .replace(/时间.*窗口/g, " ")
    .replace(/past\s+\d+\s+(?:hours?|days?|weeks?)\s+since\s+\d{4}-\d{2}-\d{2}/gi, " ")
    .replace(/\bwhen:\d+d\b/gi, " ")
    // 去掉纯指令性英文
    .replace(/\bsite:[^\s)]+/gi, " ")
    .replace(/\bsince\s+\d{4}-\d{2}-?\d{0,2}/gi, " ")
    // 保留所有中文和英文技术术语，只清理多余空格
    .replace(/\s+/g, " ")
    .trim();
}

function buildPublicNewsQuery(query: string): string {
  // 查询已经是干净的关键词（来自 buildTopicQueryPlan），只做基础清理
  const cleaned = cleanPublicNewsQuery(query);
  const safe = cleaned || "半导体";

  // 不加 when: 参数——Google News RSS 不加时间限制时自然返回最近 1-2 天的新闻，
  // 加了 when:Nd 反而会把一周前的旧闻也拉进来。精确时间过滤由下游 isWithinTimeWindow 负责。
  return safe;
}

function parseRssItems(xml: string): PublicNewsItem[] {
  return Array.from(xml.matchAll(/<item>([\s\S]*?)<\/item>/g))
    .map((match) => {
      const itemXml = match[1] ?? "";
      const rawTitle = getTagValue(itemXml, "title");
      const titleParts = decodeXml(rawTitle).split(" - ");
      const publisher = titleParts.length > 1 ? titleParts.pop() ?? "" : "";
      const title = titleParts.join(" - ") || decodeXml(rawTitle);
      const description = stripHtml(decodeXml(getTagValue(itemXml, "description")));
      const publishedAt = parseSearchResultDate(getTagValue(itemXml, "pubDate"));
      // Google News RSS <source url="..."> 只有域名（如 https://www.cls.cn），不含完整文章路径
      const sourceUrl = decodeXml(getTagAttribute(itemXml, "source", "url"));
      const sourceName = decodeXml(getTagValue(itemXml, "source"));
      // Google <link> 是每篇文章唯一的跳转 URL，用于去重和导航
      const googleLink = decodeXml(getTagValue(itemXml, "link"));
      // 从 <source url> 提取真实信源域名用于分级；如果提取不到则从 publisher 反推
      const sourceDomain = sourceUrl ? extractDomain(sourceUrl) : "";

      return {
        title,
        publisher: sourceName || publisher,
        // 用 Google 跳转链接作为唯一 URL（每篇文章不同），避免同源多篇文章被 URL 去重误杀
        url: googleLink || sourceUrl,
        publishedAt,
        description,
        sourceDomain
      };
    })
    .filter((item) => item.title || item.url || item.description);
}

function getTagValue(xml: string, tagName: string): string {
  const match = xml.match(new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`));
  return match?.[1]?.trim() ?? "";
}

function getTagAttribute(xml: string, tagName: string, attributeName: string): string {
  const match = xml.match(
    new RegExp(`<${tagName}[^>]*\\s${attributeName}=["']([^"']+)["'][^>]*>`)
  );
  return match?.[1]?.trim() ?? "";
}

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function hasChinese(value: string): boolean {
  return /[\u4e00-\u9fff]/.test(value);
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
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 20 && sentence.length < 300);

  const keywords = gapDescription
    .split(/[,，、\s]+/)
    .filter((keyword) => keyword.length > 1);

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
