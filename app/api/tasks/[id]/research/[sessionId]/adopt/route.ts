import {
  getTaskDetail
} from "@/lib/repositories/editorialTaskRepository";
import {
  getResearchSession,
  adoptCandidates
} from "@/lib/repositories/researchRepository";

type AdoptRequestBody = {
  candidateIds?: unknown;
  adoptionNote?: unknown;
};

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; sessionId: string }> }
) {
  try {
    const { id, sessionId } = await params;
    const detail = await getTaskDetail(id);

    if (!detail) {
      return Response.json({ error: "任务不存在" }, { status: 404 });
    }

    const session = await getResearchSession(sessionId);
    if (!session || session.taskId !== id) {
      return Response.json(
        { error: "研究会话不存在或不属于当前文章" },
        { status: 404 }
      );
    }

    const body = (await request.json().catch(() => null)) as AdoptRequestBody | null;
    const candidateIds = Array.isArray(body?.candidateIds)
      ? (body.candidateIds as string[])
      : [];
    const adoptionNote =
      typeof body?.adoptionNote === "string" ? body.adoptionNote : undefined;

    if (candidateIds.length === 0) {
      return Response.json(
        { error: "请选择要采纳的候选来源" },
        { status: 400 }
      );
    }

    const sourceDocuments = await adoptCandidates(
      sessionId,
      id,
      candidateIds,
      adoptionNote
    );

    return Response.json({
      success: true,
      adoptedCount: sourceDocuments.length,
      sourceDocuments
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "采纳来源失败";
    return Response.json({ error: message }, { status: 500 });
  }
}
