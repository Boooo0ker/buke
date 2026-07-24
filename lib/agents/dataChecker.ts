import { checkDraftWithMiniMax } from "@/lib/llm/minimaxDataChecker";
import type {
  ArticleTask,
  DataCheckReport,
  PublicationReadiness,
  SourceRecord
} from "@/lib/types/article";

export type DataCheckerResult = {
  summary: string;
  output: string;
  sources: SourceRecord[];
  dataCheckReport?: DataCheckReport;
  isRealDataChecker: boolean;
  publicationReadiness: PublicationReadiness;
  generationModel?: string;
};

export async function runDataChecker(
  task: ArticleTask
): Promise<DataCheckerResult> {
  return runMiniMaxDataChecker(task);
}

async function runMiniMaxDataChecker(
  task: ArticleTask
): Promise<DataCheckerResult> {
  const result = await checkDraftWithMiniMax({
    rawMaterial: task.rawMaterial,
    sourceDocuments: task.sourceDocuments,
    materialAssessment: task.materialAssessment,
    editorialBrief: task.editorialBrief,
    draftTitle: task.draftTitle,
    draftContent: task.draftContent,
    taskCreatedAt: task.createdAt,
    freshnessCheckConfig: task.freshnessCheckConfig
  });
  const report = result.report;
  const publicationReadiness: PublicationReadiness =
    report.publicationRecommendation === "blocked_until_sources_added" ||
    report.blockedClaimsCount > 0 ||
    report.overallRiskLevel === "high"
      ? "blocked_by_data_risk"
      : report.requiresManualVerification
        ? "requires_manual_verification"
        : "source_text_checked";
  const output = [
    "MiniMax 数据官已完成来源文本对照核验；当前未进行外部链接核验。",
    `核验陈述数量：${report.extractedClaims.length}`,
    `风险陈述数量：${report.riskyClaimsCount}`,
    `被阻断陈述数量：${report.blockedClaimsCount}`,
    `超过 48 小时的核心数据数量：${report.staleCoreDataCount}`,
    `风险等级：${report.overallRiskLevel}`,
    `发布建议：${report.publicationRecommendation}`,
    "",
    report.summary
  ].join("\n");

  return {
    sources: task.sources,
    summary: `MiniMax 数据官已完成来源文本对照核验；当前未进行外部链接核验。已核对 ${report.extractedClaims.length} 条陈述，风险 ${report.riskyClaimsCount} 条，阻断 ${report.blockedClaimsCount} 条，超 48 小时核心数据 ${report.staleCoreDataCount} 条。`,
    output,
    dataCheckReport: report,
    isRealDataChecker: true,
    publicationReadiness,
    generationModel: result.model
  };
}
