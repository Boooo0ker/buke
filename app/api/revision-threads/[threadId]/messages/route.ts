import { runRevisionAgent } from "@/lib/agents/revision";
import { retrieveStyleContext } from "@/lib/hermes/hermesClient";
import { checkDraftWithMiniMax } from "@/lib/llm/minimaxDataChecker";
import {
  createChatRevisionVersion,
  saveVersionDataCheckReport
} from "@/lib/repositories/articleVersionRepository";
import { getTaskDetail } from "@/lib/repositories/editorialTaskRepository";
import {
  getRevisionThread,
  saveRevisionMessage
} from "@/lib/repositories/revisionRepository";
import type {
  DataCheckReport,
  FreshnessCheckConfig,
  PublicationReadiness
} from "@/lib/types/article";

type RevisionMessageRequest = {
  message?: unknown;
  action?: unknown;
  freshnessCheckConfig?: unknown;
};

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ threadId: string }> }
) {
  try {
    const { threadId } = await params;
    const body = (await request.json().catch(() => null)) as
      | RevisionMessageRequest
      | null;
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  const action = body?.action === "create_version" ? "create_version" : "suggest";

  if (!message) {
    return Response.json({ error: "请输入修改要求" }, { status: 400 });
  }

  const thread = await getRevisionThread(threadId);
  if (!thread || !thread.baseVersion) {
    return Response.json({ error: "修改对话不存在" }, { status: 404 });
  }

  // 验证基础版本属于同一文章
  if (thread.baseVersion.taskId !== thread.taskId) {
    return Response.json(
      { error: "基础版本不属于当前文章，无法创建修改版本。" },
      { status: 400 }
    );
  }

  const detail = await getTaskDetail(thread.taskId);
  if (!detail) {
    return Response.json({ error: "任务不存在" }, { status: 404 });
  }

  const freshnessCheckConfig = normalizeFreshnessCheckConfig(
    body?.freshnessCheckConfig,
    detail.task.freshnessCheckConfig
  );
  const baseReport = findReportForVersion(
    detail.dataCheckReports,
    thread.baseVersionId
  );
  const hermesStyleContext = detail.task.hermesStyleEnabled
    ? await retrieveHermesForRevision(detail.task)
    : undefined;

  await saveRevisionMessage(threadId, {
    role: "user",
    action,
    content: message
  });

  const revisionInput = {
    taskId: thread.taskId,
    baseVersionId: thread.baseVersionId,
    baseVersion: {
      title: thread.baseVersion.title,
      lead: thread.baseVersion.lead,
      outline: thread.baseVersion.outline,
      body: thread.baseVersion.body,
      conclusion: thread.baseVersion.conclusion
    },
    instruction: message,
    recentMessages: thread.messages.slice(-10).map((item) => ({
      role: item.role,
      action: item.action,
      content: item.content
    })),
    materialAssessment: detail.task.materialAssessment,
    editorialBrief: detail.task.editorialBrief,
    sourceDocuments: detail.sourceDocuments,
    dataCheckReport: baseReport,
    hermesStyleContext,
    freshnessCheckConfig,
    action
  } as const;

  if (action === "suggest") {
    const suggestion = await runRevisionAgent(revisionInput);
    if ("revisedArticle" in suggestion) {
      return Response.json(
        { error: "Revision Agent 返回了错误的建议结构" },
        { status: 500 }
      );
    }

    await saveRevisionMessage(threadId, {
      role: "assistant",
      action: "suggest",
      content: suggestion.assistantReply,
      metadata: suggestion
    });

    return Response.json({ result: suggestion, thread: await getRevisionThread(threadId) });
  }

  const revision = await runRevisionAgent(revisionInput);
  if (!("revisedArticle" in revision)) {
    return Response.json(
      { error: "Revision Agent 返回了错误的新版本结构" },
      { status: 500 }
    );
  }

  await saveRevisionMessage(threadId, {
    role: "assistant",
    action: "create_version",
    content: revision.assistantReply,
    metadata: {
      changeSummary: revision.changeSummary,
      modifiedSections: revision.modifiedSections,
      blockedRequests: revision.blockedRequests,
      requiresNewSourceMaterial: revision.requiresNewSourceMaterial
    }
  });

  const version = await createChatRevisionVersion({
    task: detail.task,
    baseVersionId: thread.baseVersionId,
    revisionThreadId: threadId,
    revisionInstruction: message,
    title: revision.revisedArticle.title,
    lead: revision.revisedArticle.lead,
    outline: revision.revisedArticle.outline,
    body: revision.revisedArticle.body,
    conclusion: revision.revisedArticle.conclusion,
    writingNotes: revision.revisedArticle.writingNotes,
    factualWarnings: revision.revisedArticle.factualWarnings,
    generatedBy: "minimax",
    generationModel: revision.model,
    changeSummary: revision.changeSummary,
    modifiedSections: revision.modifiedSections
  });

  const draftContent = [
    `# ${revision.revisedArticle.title}`,
    revision.revisedArticle.lead,
    revision.revisedArticle.body,
    revision.revisedArticle.conclusion
  ].join("\n\n");
  const dataCheckResult = await checkDraftWithMiniMax({
    rawMaterial: detail.task.rawMaterial,
    sourceDocuments: detail.sourceDocuments,
    materialAssessment: detail.task.materialAssessment,
    editorialBrief: detail.task.editorialBrief,
    draftTitle: revision.revisedArticle.title,
    draftContent,
    taskCreatedAt: detail.task.createdAt,
    freshnessCheckConfig
  });
  const publicationReadiness = getPublicationReadiness(dataCheckResult.report);
  const revisionTask = {
    ...detail.task,
    updatedAt: new Date().toISOString(),
    draftTitle: revision.revisedArticle.title,
    outline: revision.revisedArticle.outline.join("\n"),
    draftContent: revision.revisedArticle.body,
    factualWarnings: revision.revisedArticle.factualWarnings,
    currentVersion: version.versionNumber,
    generationProvider: "minimax" as const,
    generationModel: revision.model,
    isRealDraft: true,
    dataCheckReport: dataCheckResult.report,
    isRealDataChecker: true,
    publicationReadiness,
    requiresManualVerification: true,
    freshnessCheckConfig
  };

  await saveVersionDataCheckReport({
    task: revisionTask,
    versionId: version.id,
    report: dataCheckResult.report,
    publicationReadiness
  });
  await saveRevisionMessage(threadId, {
    role: "assistant",
    action: "version_created",
    content: `已生成 V${version.versionNumber}。`,
    linkedArticleVersionId: version.id,
    metadata: { versionNumber: version.versionNumber }
  });
  await saveRevisionMessage(threadId, {
    role: "assistant",
    action: "verification_result",
    content:
      publicationReadiness === "blocked_by_data_risk"
        ? "新版文章存在来源不支持或表述扩大风险，请继续修改后再进入发布审核。"
        : "新版文章已完成来源文本对照核验，仍需人工完成外部事实确认后进入发布审核。",
    linkedArticleVersionId: version.id,
    metadata: dataCheckResult.report
  });

    return Response.json({
      result: revision,
      version,
      dataCheckReport: dataCheckResult.report,
      publicationReadiness,
      thread: await getRevisionThread(threadId)
    });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "对话修改失败，请稍后重试。"
      },
      { status: 500 }
    );
  }
}

async function retrieveHermesForRevision(task: { id: string; contentType: "deep_article"; draftTitle: string; selectedAngle: string; styleTags: string[] }) {
  try {
    return await retrieveStyleContext({
      taskId: task.id,
      articleType: task.contentType,
      topic: task.draftTitle || task.selectedAngle || "半导体行业文章",
      selectedAngle: task.selectedAngle || undefined,
      styleTags: task.styleTags,
      purpose: "revision_editing"
    });
  } catch {
    return undefined;
  }
}

function normalizeFreshnessCheckConfig(
  value: unknown,
  fallback: FreshnessCheckConfig
): FreshnessCheckConfig {
  if (typeof value !== "object" || value === null) {
    return fallback;
  }

  const record = value as Record<string, unknown>;
  const enabled = record.enabled === true && record.enabledByUser === true;

  return {
    enabled,
    windowHours: 48,
    enabledByUser: enabled,
    reason: typeof record.reason === "string" ? record.reason : undefined
  };
}

function findReportForVersion(
  reports: { articleVersionId: string | null; report: unknown }[],
  versionId: string
): DataCheckReport | undefined {
  const report = reports.find((item) => item.articleVersionId === versionId)
    ?.report;

  if (isDataCheckReport(report)) {
    return report;
  }

  return undefined;
}

function isDataCheckReport(value: unknown): value is DataCheckReport {
  return (
    typeof value === "object" &&
    value !== null &&
    "checkerType" in value &&
    "extractedClaims" in value
  );
}

function getPublicationReadiness(report: DataCheckReport): PublicationReadiness {
  if (
    report.publicationRecommendation === "blocked_until_sources_added" ||
    report.blockedClaimsCount > 0 ||
    report.overallRiskLevel === "high"
  ) {
    return "blocked_by_data_risk";
  }

  return report.requiresManualVerification
    ? "requires_manual_verification"
    : "source_text_checked";
}
