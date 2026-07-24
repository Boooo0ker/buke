import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export type ArticleCategory =
  | "快讯"
  | "深度分析"
  | "产业观察"
  | "公司动态"
  | "技术解读"
  | "政策解读"
  | "投融资"
  | "展会活动"
  | "招商线索"
  | "其他";

export type ArticleGenerationSummary = {
  id: string;
  articleId: string;
  title: string;
  generatedAt: string;
  category: ArticleCategory;
  sourceType?: "manual_input" | "news_search" | "uploaded_material" | "web_research" | "mixed";
  sourceSummary?: string;
  writingSkill?: string;
  modelUsed?: string;
  webSearchEnabled: boolean;
  timeRangeEnabled?: boolean;
  timeRange?: {
    startTime?: string;
    endTime?: string;
  };
  finalScore?: number;
  qualityLevel?: "excellent" | "good" | "average" | "poor";
  usable: boolean | null;
  unusableReasonTags?: string[];
  unusableReason?: string;
  status: "generated" | "usable" | "unusable" | "needs_revision" | "published";
  editorNote?: string;
  createdAt: string;
  updatedAt: string;
};

const storagePath = path.join(
  process.cwd(),
  ".data",
  "article-generation-summaries.json"
);

export async function listArticleGenerationSummaries() {
  return readSummaries();
}

export async function upsertArticleGenerationSummary(
  summary: ArticleGenerationSummary
) {
  const summaries = await readSummaries();
  const existing = summaries.find((item) => item.articleId === summary.articleId);
  const nextSummary: ArticleGenerationSummary = existing
    ? {
        ...existing,
        ...summary,
        id: existing.id,
        usable: existing.usable,
        unusableReasonTags: existing.unusableReasonTags,
        unusableReason: existing.unusableReason,
        status: existing.status === "generated" ? summary.status : existing.status,
        editorNote: existing.editorNote,
        createdAt: existing.createdAt,
        updatedAt: summary.updatedAt
      }
    : summary;
  const nextSummaries = [
    nextSummary,
    ...summaries.filter((item) => item.articleId !== summary.articleId)
  ];

  await writeSummaries(nextSummaries);
  return nextSummary;
}

export async function updateArticleGenerationSummary(
  id: string,
  patch: Partial<ArticleGenerationSummary>
) {
  const summaries = await readSummaries();
  const nextSummaries = summaries.map((summary) =>
    summary.id === id
      ? {
          ...summary,
          ...patch,
          id: summary.id,
          articleId: summary.articleId,
          updatedAt: new Date().toISOString()
        }
      : summary
  );
  const updated = nextSummaries.find((summary) => summary.id === id) ?? null;

  await writeSummaries(nextSummaries);
  return updated;
}

export async function deleteArticleGenerationSummary(id: string) {
  const summaries = await readSummaries();
  const nextSummaries = summaries.filter((summary) => summary.id !== id);
  await writeSummaries(nextSummaries);
}

async function readSummaries(): Promise<ArticleGenerationSummary[]> {
  try {
    const content = await readFile(storagePath, "utf8");
    const parsed = JSON.parse(content) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter(isArticleGenerationSummary)
      : [];
  } catch {
    return [];
  }
}

async function writeSummaries(summaries: ArticleGenerationSummary[]) {
  await mkdir(path.dirname(storagePath), { recursive: true });
  await writeFile(storagePath, JSON.stringify(summaries, null, 2), "utf8");
}

function isArticleGenerationSummary(
  value: unknown
): value is ArticleGenerationSummary {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    "articleId" in value &&
    "title" in value &&
    "generatedAt" in value
  );
}
