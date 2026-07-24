import { runArticleRuleGuardCheck } from "@/lib/editorialRules/articleRuleGuard";
import type { ArticleRuleGuardReport, ArticleTask } from "@/lib/types/article";

export type RuleGuardResult = {
  summary: string;
  output: string;
  ruleGuardReport: ArticleRuleGuardReport;
};

export function runRuleGuard(task: ArticleTask): RuleGuardResult {
  const report = runArticleRuleGuardCheck(task);

  return {
    ruleGuardReport: report,
    summary: report.summary,
    output: [
      "编辑规则硬闸门检查：",
      `决策：${report.decision}`,
      `命中规则数：${report.violations.length}`,
      "",
      "违规项：",
      ...(report.violations.length
        ? report.violations.map(
            (violation) =>
              `- [${violation.level}] ${violation.reason}\n  原文：${violation.matchedText}\n  建议：${violation.rewrite}`
          )
        : ["- 未命中禁用事实、错误技术分类或重复结论。"]),
      "",
      "建议替代表达：",
      ...(report.rewrittenSuggestions.length
        ? report.rewrittenSuggestions.map((suggestion) => `- ${suggestion}`)
        : ["- 暂无。"])
    ].join("\n")
  };
}
