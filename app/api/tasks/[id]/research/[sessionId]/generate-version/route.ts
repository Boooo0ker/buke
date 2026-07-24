import { checkDraftWithMiniMax } from "@/lib/llm/minimaxDataChecker";
import { runRevisionAgent } from "@/lib/agents/revision";
import {
  getTaskDetail,
  updateTaskSnapshot
} from "@/lib/repositories/editorialTaskRepository";
import {
  getResearchSession,
  getCandidatesForSession
} from "@/lib/repositories/researchRepository";
import {
  createChatRevisionVersion,
  saveVersionDataCheckReport
} from "@/lib/repositories/articleVersionRepository";
import type {
  DataCheckReport,
  PublicationReadiness
} from "@/lib/types/article";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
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

    if (session.status !== "sources_adopted") {
      return Response.json(
        { error: "请先采纳来源，再生成补充版本" },
        { status: 400 }
      );
    }

    // 获取已采纳的来源
    const candidates = await getCandidatesForSession(sessionId);
    const adoptedCandidates = candidates.filter((c) => c.adopted);

    if (adoptedCandidates.length === 0) {
      return Response.json(
        { error: "没有已采纳的来源" },
        { status: 400 }
      );
    }

    // 获取当前最新版本
    const currentVersion = detail.articleVersions.find((v) => v.isCurrent);
    if (!currentVersion) {
      return Response.json(
        { error: "当前文章没有版本" },
        { status: 400 }
      );
    }

    // 构建补充说明
    const supplementNote = [
      "基于联网补充来源生成新版本。",
      "",
      "已采纳来源：",
      ...adoptedCandidates.map(
        (c) => `- ${c.title} (${c.publisher}): ${c.evidenceSnippets[0] ?? "无证据片段"}`
      ),
      "",
      "请在现有文章基础上，补充这些来源中的相关信息，但不要删除原有内容。"
    ].join("\n");

    // 调用 Revision Agent 生成新版本
    const revision = await runRevisionAgent({
      taskId: id,
      baseVersionId: currentVersion.id,
      baseVersion: {
        title: currentVersion.title,
        lead: currentVersion.lead ?? "",
        outline: currentVersion.outline,
        body: currentVersion.body,
        conclusion: currentVersion.conclusion ?? ""
      },
      instruction: supplementNote,
      recentMessages: [],
      materialAssessment: detail.task.materialAssessment,
      editorialBrief: detail.task.editorialBrief,
      sourceDocuments: detail.sourceDocuments,
      dataCheckReport: detail.task.dataCheckReport,
      freshnessCheckConfig: detail.task.freshnessCheckConfig,
      action: "create_version"
    });

    if (!("revisedArticle" in revision)) {
      return Response.json(
        { error: "Revision Agent 返回了错误的结构" },
        { status: 500 }
      );
    }

    // 创建新版本
    const version = await createChatRevisionVersion({
      task: detail.task,
      baseVersionId: currentVersion.id,
      revisionThreadId: null,
      createdFrom: "external_research",
      revisionInstruction: supplementNote,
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

    // 执行数据核验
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
      freshnessCheckConfig: detail.task.freshnessCheckConfig
    });

    const publicationReadiness = getPublicationReadiness(dataCheckResult.report);

    // 保存核验报告
    await saveVersionDataCheckReport({
      task: {
        ...detail.task,
        updatedAt: new Date().toISOString()
      },
      versionId: version.id,
      report: dataCheckResult.report,
      publicationReadiness
    });

    // 更新任务快照
    await updateTaskSnapshot({
      ...detail.task,
      updatedAt: new Date().toISOString(),
      draftTitle: revision.revisedArticle.title,
      outline: revision.revisedArticle.outline.join("\n"),
      draftContent: revision.revisedArticle.body,
      factualWarnings: revision.revisedArticle.factualWarnings,
      currentVersion: version.versionNumber,
      generationProvider: "minimax",
      generationModel: revision.model,
      isRealDraft: true,
      dataCheckReport: dataCheckResult.report,
      isRealDataChecker: true,
      publicationReadiness,
      requiresManualVerification: true,
      adoptedExternalSourceCount:
        detail.task.adoptedExternalSourceCount + adoptedCandidates.length
    });

    return Response.json({
      success: true,
      version,
      dataCheckReport: dataCheckResult.report,
      publicationReadiness,
      message: `已生成 V${version.versionNumber}，基于联网补充来源。`
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "生成补充版本失败";
    return Response.json({ error: message }, { status: 500 });
  }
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
