import { checkTechTaxonomyWithMiniMax } from "@/lib/llm/minimaxTechTaxonomy";
import type { ArticleTask, TechTaxonomyReport } from "@/lib/types/article";

export type TechTaxonomyCheckerResult = {
  summary: string;
  output: string;
  techTaxonomyReport: TechTaxonomyReport;
  generationModel?: string;
};

export async function runTechTaxonomyChecker(
  task: ArticleTask
): Promise<TechTaxonomyCheckerResult> {
  const result = await checkTechTaxonomyWithMiniMax({
    draftTitle: task.draftTitle,
    draftContent: task.draftContent,
    sourceDocuments: task.sourceDocuments,
    factLedger: task.factLedger,
    dataCheckReport: task.dataCheckReport
  });
  const report = result.report;

  return {
    techTaxonomyReport: report,
    generationModel: result.model,
    summary: `技术校对完成：${report.issues.length} 个问题，风险 ${report.overallRiskLevel}。`,
    output: [
      `模型：${result.model}`,
      report.summary,
      `整体风险：${report.overallRiskLevel}`,
      `需要人工复核：${report.manualReviewRequired ? "是" : "否"}`,
      "",
      "问题列表：",
      ...(report.issues.length
        ? report.issues.map(
            (issue) =>
              `- [${issue.riskLevel}] ${issue.term}：${issue.issue}；建议：${issue.recommendation}`
          )
        : ["- 未发现明显技术分类风险"])
    ].join("\n")
  };
}
