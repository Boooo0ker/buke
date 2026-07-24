import type { SourceDocument } from "@/lib/types/article";

const MAX_SOURCES = 8;
const MAX_CONTENT_LENGTH = 24000;
const MIN_EXTRACTED_TEXT_LENGTH = 300;

type FetchResult = {
  content: string;
  title?: string;
  publishedAt?: string;
  publisher?: string;
};

export async function enrichSourceDocumentsWithWebText(
  sourceDocuments: SourceDocument[]
): Promise<SourceDocument[]> {
  const limitedSources = sourceDocuments.slice(0, MAX_SOURCES);

  return Promise.all(
    limitedSources.map(async (source) => {
      if (!source.url || !isHttpUrl(source.url)) {
        return source;
      }

      try {
        const fetched = await fetchArticleText(source.url);
        if (fetched.content.length < MIN_EXTRACTED_TEXT_LENGTH) {
          return {
            ...source,
            note: appendNote(
              source.note,
              "已尝试读取网页，但未提取到足够长的正文，继续使用手填来源文本。"
            )
          };
        }

        const currentContent = source.content.trim();
        const nextContent =
          fetched.content.length > currentContent.length
            ? fetched.content
            : currentContent;

        return {
          ...source,
          title: source.title.trim() || fetched.title || source.title,
          publisher: source.publisher.trim() || fetched.publisher || source.publisher,
          publishedAt: source.publishedAt || fetched.publishedAt,
          content: nextContent.slice(0, MAX_CONTENT_LENGTH),
          externallyFetched: true,
          externalVerificationStatus: "not_performed",
          note: appendNote(
            source.note,
            "已自动读取网页正文；这代表来源文本可用于对照，不代表外部事实已核实。"
          )
        };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "网页正文读取失败";
        return {
          ...source,
          note: appendNote(source.note, `网页正文读取失败：${message}`)
        };
      }
    })
  );
}

export async function fetchArticleText(url: string): Promise<FetchResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(url, {
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36",
        Referer: new URL(url).origin
      },
      signal: controller.signal,
      redirect: "follow"
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("text/html")) {
      throw new Error("目标不是 HTML 页面");
    }

    const html = await response.text();
    return {
      title: extractTitle(html),
      publishedAt: extractPublishedAt(html),
      publisher: extractPublisher(html, url),
      content: extractReadableText(html)
    };
  } finally {
    clearTimeout(timeout);
  }
}

function extractReadableText(html: string): string {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");

  const candidates = [
    ...extractTagBlocks(cleaned, "article"),
    ...extractTagBlocks(cleaned, "main"),
    ...extractClassOrIdBlocks(cleaned, [
      "article",
      "content",
      "正文",
      "main_content",
      "articleContent",
      "text",
      "news_text",
      "cnt_bd",
      "post_content"
    ])
  ];

  const candidateText = candidates
    .map(htmlToText)
    .filter((text) => text.length >= MIN_EXTRACTED_TEXT_LENGTH)
    .sort((a, b) => scoreText(b) - scoreText(a))[0];

  if (candidateText) {
    return normalizeText(candidateText);
  }

  const paragraphs = Array.from(cleaned.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi))
    .map((match) => htmlToText(match[1]))
    .filter((paragraph) => paragraph.length >= 20);

  if (paragraphs.length) {
    return normalizeText(paragraphs.join("\n"));
  }

  return normalizeText(htmlToText(cleaned));
}

function extractTagBlocks(html: string, tag: string): string[] {
  const pattern = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi");
  return Array.from(html.matchAll(pattern)).map((match) => match[1]);
}

function extractClassOrIdBlocks(html: string, keywords: string[]): string[] {
  const keywordPattern = keywords
    .map((keyword) => escapeRegExp(keyword))
    .join("|");
  const pattern = new RegExp(
    `<(div|section)\\b[^>]*(?:class|id)=["'][^"']*(?:${keywordPattern})[^"']*["'][^>]*>([\\s\\S]*?)<\\/\\1>`,
    "gi"
  );

  return Array.from(html.matchAll(pattern)).map((match) => match[2]);
}

function extractTitle(html: string): string | undefined {
  const metaTitle = getMetaContent(html, ["og:title", "twitter:title"]);
  const title = metaTitle ?? html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  return title ? normalizeText(htmlToText(title)).slice(0, 120) : undefined;
}

function extractPublishedAt(html: string): string | undefined {
  return getMetaContent(html, [
    "article:published_time",
    "pubdate",
    "publishdate",
    "publish_date",
    "date",
    "weibo: article:create_at"
  ]);
}

function extractPublisher(html: string, url: string): string {
  return (
    getMetaContent(html, ["og:site_name", "application-name"]) ??
    new URL(url).hostname.replace(/^www\./, "")
  );
}

function getMetaContent(html: string, keys: string[]): string | undefined {
  for (const key of keys) {
    const propertyPattern = new RegExp(
      `<meta\\b[^>]*(?:property|name)=["']${escapeRegExp(
        key
      )}["'][^>]*content=["']([^"']+)["'][^>]*>`,
      "i"
    );
    const contentPattern = new RegExp(
      `<meta\\b[^>]*content=["']([^"']+)["'][^>]*(?:property|name)=["']${escapeRegExp(
        key
      )}["'][^>]*>`,
      "i"
    );
    const match = html.match(propertyPattern) ?? html.match(contentPattern);
    if (match?.[1]) {
      return decodeHtmlEntities(match[1]).trim();
    }
  }

  return undefined;
}

function htmlToText(value: string): string {
  return decodeHtmlEntities(
    value
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n")
      .replace(/<\/h[1-6]>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  );
}

function normalizeText(value: string): string {
  return value
    .replace(/\r/g, "\n")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCharCode(Number(code))
    )
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCharCode(parseInt(code, 16))
    );
}

function scoreText(value: string): number {
  const punctuationScore = (value.match(/[。！？.!?]/g) ?? []).length * 20;
  return value.length + punctuationScore;
}

function appendNote(note: string, addition: string): string {
  const trimmedNote = note.trim();
  return trimmedNote ? `${trimmedNote}；${addition}` : addition;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
