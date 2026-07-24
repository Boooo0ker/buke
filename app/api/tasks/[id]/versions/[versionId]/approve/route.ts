import { approveArticleVersion } from "@/lib/repositories/hermesRepository";

type ApproveBody = {
  adoptionReason?: unknown;
  styleTags?: unknown;
  editorFeedback?: unknown;
};

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; versionId: string }> }
) {
  const { id, versionId } = await params;
  const body = (await request.json().catch(() => null)) as ApproveBody | null;
  const adoptionReason =
    typeof body?.adoptionReason === "string" ? body.adoptionReason.trim() : "";

  if (!adoptionReason) {
    return Response.json({ error: "请填写采用原因" }, { status: 400 });
  }

  await approveArticleVersion({
    taskId: id,
    versionId,
    adoptionReason,
    styleTags: normalizeStringArray(body?.styleTags),
    editorFeedback: normalizeStringArray(body?.editorFeedback)
  });

  return Response.json({ ok: true });
}

function normalizeStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}
