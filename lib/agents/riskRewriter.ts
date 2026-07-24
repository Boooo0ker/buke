import { rewriteRiskyDraftWithMiniMax } from "@/lib/llm/minimaxRiskRewriter";
import type { ArticleTask, RiskRewriteReport } from "@/lib/types/article";

export type RiskRewriterResult = {
  summary: string;
  output: string;
  riskRewriteReport: RiskRewriteReport;
  draftTitle: string;
  draftContent: string;
  factualWarnings: string[];
  generationModel?: string;
};

export async function runRiskRewriter(
  task: ArticleTask
): Promise<RiskRewriterResult> {
  if (!task.draftInspectionReport) {
    throw new Error("缺少内部审稿报告，无法进行风险改写。");
  }

  if (task.draftInspectionReport.overallDecision === "pass") {
    return {
      riskRewriteReport: {
        rewrittenAt: new Date().toISOString(),
        changed: false,
        summary: "内部审稿已通过，无需风险改写。",
        revisedTitle: task.draftTitle,
        riskRewrittenArticleVersion: task.draftContent,
        revisedContent: task.draftContent,
        factualWarnings: [],
        paragraphRisks: [],
        movedToBoundary: [],
        changes: [],
        remainingRisks: []
      },
      draftTitle: task.draftTitle,
      draftContent: task.draftContent,
      factualWarnings: task.factualWarnings,
      summary: "内部审稿已通过，风险改写跳过。",
      output: "内部审稿结论为 pass，firstDraft 直接进入后续核验。",
      generationModel: task.generationModel
    };
  }

  const result = await rewriteRiskyDraftWithMiniMax({
    writerDraft: task.draftContent,
    draftInspectionReport: task.draftInspectionReport,
    editorBrief: task.editorialBrief,
    sourceDocuments: task.sourceDocuments,
    dataCheckReport: task.dataCheckReport
  });
  const report = result.report;
  const overConservativeWarning = buildOverConservativeWarning(task);
  if (overConservativeWarning) {
    report.remainingRisks = Array.from(
      new Set([...(report.remainingRisks ?? []), overConservativeWarning])
    );
    report.factualWarnings = Array.from(
      new Set([...report.factualWarnings, overConservativeWarning])
    );
  }
  const nextTitle = report.revisedTitle || task.draftTitle;
  const factualWarnings = Array.from(
    new Set([
      ...task.factualWarnings,
      ...report.factualWarnings,
      ...report.movedToBoundary,
      ...(report.remainingRisks ?? [])
    ])
  );

  return {
    riskRewriteReport: report,
    draftTitle: nextTitle,
    draftContent: report.riskRewrittenArticleVersion || report.revisedContent,
    factualWarnings,
    generationModel: result.model,
    summary: `风险改写完成：${report.changed ? "已调整正文" : "未改动正文"}，变更 ${report.changes?.length ?? 0} 处。`,
    output: [
      `模型：${result.model}`,
      report.summary,
      "",
      "改写变更：",
      ...(report.changes?.length
        ? report.changes.map(
            (change) =>
              `- ${change.reason}\n  原文：${change.original}\n  改后：${change.revised}`
          )
        : ["- 暂无"]),
      "",
      "移入信息边界的内容：",
      ...(report.movedToBoundary.length
        ? report.movedToBoundary.map((item) => `- ${item}`)
        : ["- 暂无"]),
      "",
      "仍需核验：",
      ...(report.remainingRisks?.length
        ? report.remainingRisks.map((risk) => `- ${risk}`)
        : ["- 暂无"])
    ].join("\n")
  };
}

function buildOverConservativeWarning(task: ArticleTask) {
  const dataClaims = task.dataCheckReport?.extractedClaims.filter((claim) =>
    ["performance_data", "market", "finance", "commercialization", "time"].includes(
      claim.category
    )
  ) ?? [];

  if (!dataClaims.length) {
    return "";
  }

  const movedOrDeletedCount = dataClaims.filter(
    (claim) =>
      claim.decision === "move_to_info_boundary" ||
      claim.decision === "delete"
  ).length;
  const allRemoved = movedOrDeletedCount === dataClaims.length;
  const movedRatio = movedOrDeletedCount / dataClaims.length;

  if (allRemoved || movedRatio > 0.7) {
    return "当前改写过度保守。请检查 DataClaimGuard 是否正确识别用户素材中的数据，或补充权威来源后再生成发布稿。";
  }

  return "";
}
