import {
  listArticleGenerationSummaries,
  upsertArticleGenerationSummary,
  type ArticleGenerationSummary
} from "@/lib/repositories/articleGenerationSummaryRepository";

export const runtime = "nodejs";

export async function GET() {
  const summaries = await listArticleGenerationSummaries();
  return Response.json({ summaries });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as
    | Partial<ArticleGenerationSummary>
    | null;

  if (!body?.id || !body.articleId || !body.title || !body.generatedAt) {
    return Response.json({ error: "summary 字段不完整" }, { status: 400 });
  }

  const now = new Date().toISOString();
  const summary = await upsertArticleGenerationSummary({
    id: body.id,
    articleId: body.articleId,
    title: body.title,
    generatedAt: body.generatedAt,
    category: body.category ?? "其他",
    sourceType: body.sourceType,
    sourceSummary: body.sourceSummary,
    writingSkill: body.writingSkill,
    modelUsed: body.modelUsed,
    webSearchEnabled: body.webSearchEnabled === true,
    timeRangeEnabled: body.timeRangeEnabled === true,
    timeRange: body.timeRange,
    finalScore: body.finalScore,
    qualityLevel: body.qualityLevel,
    usable: body.usable ?? null,
    unusableReasonTags: body.unusableReasonTags,
    unusableReason: body.unusableReason,
    status: body.status ?? "generated",
    editorNote: body.editorNote,
    createdAt: body.createdAt ?? now,
    updatedAt: body.updatedAt ?? now
  });

  return Response.json({ summary });
}
