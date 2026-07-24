import { buildFactLedgerWithMiniMax } from "@/lib/llm/minimaxFactLedger";
import type { ArticleTask, FactLedgerReport } from "@/lib/types/article";

export type FactLedgerResult = {
  summary: string;
  output: string;
  factLedger: FactLedgerReport;
  generationModel?: string;
};

export async function runFactLedger(task: ArticleTask): Promise<FactLedgerResult> {
  const result = await buildFactLedgerWithMiniMax({
    rawMaterial: task.rawMaterial,
    materialAssessment: task.materialAssessment,
    sourceDocuments: task.sourceDocuments
  });
  const report = result.report;

  return {
    factLedger: report,
    generationModel: result.model,
    summary: `事实台账已建立：${report.claims.length} 条 claim，可入正文 ${report.usableClaimIds.length} 条。`,
    output: [
      `模型：${result.model}`,
      report.summary,
      "",
      "可入正文 claims：",
      ...report.claims
        .filter((claim) => report.usableClaimIds.includes(claim.id))
        .map((claim) => `- [${claim.sourceGrade}/${claim.status}] ${claim.claim}`),
      "",
      "信息边界与待核验项：",
      ...(report.informationBoundary.length
        ? report.informationBoundary.map((item) => `- ${item}`)
        : ["- 暂无"])
    ].join("\n")
  };
}
