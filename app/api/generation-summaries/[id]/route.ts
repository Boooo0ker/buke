import {
  deleteArticleGenerationSummary,
  updateArticleGenerationSummary,
  type ArticleGenerationSummary
} from "@/lib/repositories/articleGenerationSummaryRepository";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as
    | Partial<ArticleGenerationSummary>
    | null;

  if (!body) {
    return Response.json({ error: "请求体为空" }, { status: 400 });
  }

  const summary = await updateArticleGenerationSummary(id, body);
  if (!summary) {
    return Response.json({ error: "记录不存在" }, { status: 404 });
  }

  return Response.json({ summary });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  await deleteArticleGenerationSummary(id);
  return Response.json({ ok: true });
}
