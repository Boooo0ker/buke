import {
  syncEditorialFeedback,
  syncExcellentExample
} from "@/lib/hermes/hermesClient";
import type { HermesFeedbackPayload, HermesSyncType } from "@/lib/hermes/types";
import {
  completeHermesSyncRecord,
  createHermesPayloadHash,
  createHermesSyncRecord,
  failHermesSyncRecord,
  findSuccessfulHermesSync,
  getApprovedVersionForHermes
} from "@/lib/repositories/hermesRepository";

type SyncBody = {
  syncType?: unknown;
  adoptionReason?: unknown;
  styleTags?: unknown;
  editorFeedback?: unknown;
  selectedExcerpt?: unknown;
};

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; versionId: string }> }
) {
  const { id, versionId } = await params;
  const body = (await request.json().catch(() => null)) as SyncBody | null;
  const syncType = normalizeSyncType(body?.syncType);
  const version = await getApprovedVersionForHermes(id, versionId);

  if (!version) {
    return Response.json(
      { error: "请先将该版本标记为最终采用稿，再同步调性记忆。" },
      { status: 400 }
    );
  }

  const payload: HermesFeedbackPayload = {
    taskId: id,
    versionId,
    articleTitle: version.title,
    articleType: "deep_article",
    topicTags: [],
    styleTags: normalizeStringArray(body?.styleTags),
    editorFeedback: normalizeStringArray(body?.editorFeedback),
    adoptionReason:
      typeof body?.adoptionReason === "string" && body.adoptionReason.trim()
        ? body.adoptionReason.trim()
        : version.adoptionReason ?? "",
    selectedExcerpt:
      typeof body?.selectedExcerpt === "string"
        ? body.selectedExcerpt.slice(0, 2000)
        : undefined,
    syncType
  };
  const payloadHash = createHermesPayloadHash(payload);
  const existing = await findSuccessfulHermesSync({
    versionId,
    syncType,
    payloadHash
  });

  if (existing) {
    return Response.json({
      status: "synced",
      duplicated: true,
      message: "相同内容已同步过 Hermes。"
    });
  }

  const record = await createHermesSyncRecord({
    taskId: id,
    versionId,
    syncType,
    payload,
    payloadHash
  });

  try {
    const result =
      syncType === "excellent_example"
        ? await syncExcellentExample(payload)
        : await syncEditorialFeedback(payload);
    await completeHermesSyncRecord({ id: record.id, result });
    return Response.json({ result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Hermes 同步失败";
    await failHermesSyncRecord({ id: record.id, errorMessage: message });
    return Response.json({ error: message }, { status: 502 });
  }
}

function normalizeSyncType(value: unknown): HermesSyncType {
  return value === "excellent_example" ? "excellent_example" : "editor_feedback";
}

function normalizeStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}
