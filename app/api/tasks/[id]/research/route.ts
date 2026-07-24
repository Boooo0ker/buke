import { runResearchAgent } from "@/lib/agents/research";
import {
  getTaskDetail
} from "@/lib/repositories/editorialTaskRepository";
import {
  createResearchSession,
  updateResearchSession,
  saveExternalSourceCandidates,
  getResearchSessionsForTask,
  getCandidatesForSession
} from "@/lib/repositories/researchRepository";

type ResearchRequestBody = {
  triggeredBy?: unknown;
  selectedGapIds?: unknown;
  researchConfig?: unknown;
};

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const detail = await getTaskDetail(id);

    if (!detail) {
      return Response.json({ error: "任务不存在" }, { status: 404 });
    }

    // 检查是否已保存文章
    if (!detail.task.draftContent) {
      return Response.json(
        { error: "请先生成并保存文章初稿，再进行联网补充研究。" },
        { status: 400 }
      );
    }

    const body = (await request.json().catch(() => null)) as ResearchRequestBody | null;
    const triggeredBy =
      body?.triggeredBy === "data_checker_insufficient"
        ? "data_checker_insufficient"
        : "manual";

    // 创建研究会话
    const sessionId = await createResearchSession(id, triggeredBy, []);

    try {
      // 运行研究 Agent
      const review = await runResearchAgent({
        task: detail.task,
        sourceDocuments: detail.sourceDocuments,
        dataCheckReport: detail.task.dataCheckReport,
        sessionId
      });

      // 保存候选来源
      if (review.candidates.length > 0) {
        await saveExternalSourceCandidates(review.candidates);
      }

      // 更新会话状态
      await updateResearchSession(
        sessionId,
        review.candidates.length > 0 ? "results_ready" : "failed",
        review.summary
      );

      return Response.json({
        sessionId,
        review,
        candidates: review.candidates
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "研究执行失败";
      await updateResearchSession(sessionId, "failed", undefined, message);
      throw error;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "研究请求失败";
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const detail = await getTaskDetail(id);

    if (!detail) {
      return Response.json({ error: "任务不存在" }, { status: 404 });
    }

    const sessions = await getResearchSessionsForTask(id);

    // 获取每个会话的候选来源
    const sessionsWithCandidates = await Promise.all(
      sessions.map(async (session) => ({
        ...session,
        candidates: await getCandidatesForSession(session.id)
      }))
    );

    return Response.json({ sessions: sessionsWithCandidates });
  } catch (error) {
    const message = error instanceof Error ? error.message : "查询研究记录失败";
    return Response.json({ error: message }, { status: 500 });
  }
}
