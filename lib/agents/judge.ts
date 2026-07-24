import type {
  ArticleTask,
  QualityScore
} from "@/lib/types/article";

export type JudgeResult = {
  summary: string;
  output: string;
  qualityScore: QualityScore;
  status: ArticleTask["status"];
  revisionCount: number;
};

function createScore(task: ArticleTask): QualityScore {
  const report = task.dataCheckReport;
  const draftLength = task.draftContent.replace(/\s/g, "").length;
  const score = {
    titleScore: task.draftTitle.length >= 10 ? 8.5 : 7.2,
    structureScore: task.outline && task.draftContent ? 8.4 : 6.8,
    dataScore: scoreDataRisk(task),
    readabilityScore: draftLength >= 1200 ? 8.2 : 7.0,
    lengthScore: draftLength >= 2800 ? 8.6 : draftLength >= 1600 ? 7.6 : 6.8
  };
  const totalScore = calculateTotal(score);
  const passed =
    totalScore >= 8 &&
    task.publicationReadiness === "source_text_checked" &&
    (report?.blockedClaimsCount ?? 0) === 0 &&
    (report?.overallRiskLevel ?? "medium") !== "high" &&
    task.ruleGuardReport?.decision !== "rejected" &&
    task.ruleGuardReport?.decision !== "manual_review" &&
    task.ruleGuardReport?.decision !== "rewrite_required" &&
    task.draftInspectionReport?.overallDecision === "pass" &&
    !hasHardRejectRisk(task) &&
    !requiresManualRiskReview(task);

  return {
    ...score,
    totalScore,
    passed,
    reasons: buildReasons(task, draftLength),
    revisionSuggestions: buildRevisionSuggestions(task, draftLength)
  };
}

function calculateTotal(score: Omit<QualityScore, "totalScore" | "passed" | "reasons" | "revisionSuggestions">) {
  const total =
    score.titleScore * 0.25 +
    score.structureScore * 0.25 +
    score.dataScore * 0.25 +
    score.readabilityScore * 0.15 +
    score.lengthScore * 0.1;
  return Number(total.toFixed(1));
}

export function runJudge(task: ArticleTask): JudgeResult {
  const qualityScore = createScore(task);
  const revisionCount = qualityScore.passed
    ? task.revisionCount
    : task.revisionCount + 1;
  const status = getJudgeStatus(task, qualityScore.passed, revisionCount);
  const verdict =
    status === "passed"
      ? "通过"
      : status === "manual_review"
        ? "建议人工介入"
        : "打回";

  return {
    qualityScore,
    status,
    revisionCount,
    summary: `裁定结果：${verdict}，加权总分 ${qualityScore.totalScore}。`,
    output: [
      "交付阶段真实质检：基于初稿正文、来源文本核验报告和发布准备状态自动裁定。",
      "五项评分：",
      `- 标题：${qualityScore.titleScore}`,
      `- 结构：${qualityScore.structureScore}`,
      `- 数据：${qualityScore.dataScore}`,
      `- 阅读：${qualityScore.readabilityScore}`,
      `- 篇幅：${qualityScore.lengthScore}`,
      `加权总分：${qualityScore.totalScore}`,
      `最终裁定：${verdict}`,
      "打回原因：",
      ...qualityScore.reasons.map((reason) => `- ${reason}`),
      "修改建议：",
      ...qualityScore.revisionSuggestions.map((suggestion) => `- ${suggestion}`),
      task.publicationReadiness === "requires_manual_verification"
        ? "来源文本已完成对照，但仍需人工外部核验后发布。"
        : revisionCount >= 2
          ? "连续两轮未达标，建议人工介入"
          : "未触发人工介入。"
    ].join("\n")
  };
}

function scoreDataRisk(task: ArticleTask) {
  const report = task.dataCheckReport;
  if (!report) {
    return 6.5;
  }
  if (task.publicationReadiness === "blocked_by_data_risk") {
    return 5.8;
  }
  if (hasHardRejectRisk(task)) {
    return 5.4;
  }
  if (requiresManualRiskReview(task)) {
    return 6.4;
  }
  if (report.overallRiskLevel === "high" || report.blockedClaimsCount > 0) {
    return 6.2;
  }
  if (report.requiresManualVerification || report.overallRiskLevel === "medium") {
    return 7.4;
  }
  return 8.6;
}

function buildReasons(task: ArticleTask, draftLength: number) {
  const report = task.dataCheckReport;
  const reasons: string[] = [];

  if (!report) {
    reasons.push("尚未生成来源文本核验报告。");
  } else if (task.publicationReadiness === "blocked_by_data_risk") {
    reasons.push("数据官发现阻断性事实风险，当前不可发布。");
  } else if (task.publicationReadiness === "requires_manual_verification") {
    reasons.push("来源文本对照已完成，但仍需要编辑人工完成外部事实确认。");
  } else {
    reasons.push("来源文本核验通过，未发现阻断性事实风险。");
  }

  if (draftLength < 2800) {
    reasons.push("正式稿篇幅未达到 3000 字左右的交付目标。");
  }

  if (task.editorialBrief?.additionalResearchNeeded.length) {
    reasons.push("总编简报仍列出待补充资料，需要编辑确认是否已解决。");
  }

  if (hasCGradeCoreRisk(task)) {
    reasons.push("内部观察素材支撑的内容出现在标题或导语附近，需要确认没有写成官方确认或已坐实事实。");
  }

  if (task.techTaxonomyReport?.overallRiskLevel === "high") {
    reasons.push("技术分类、产品型号、架构名称或性能数据存在高风险校对问题。");
  }

  if (task.ruleGuardReport && task.ruleGuardReport.decision !== "pass") {
    reasons.push(`编辑规则硬闸门判定为 ${task.ruleGuardReport.decision}，存在禁用事实、分类或结构问题。`);
  }

  if (task.draftInspectionReport) {
    reasons.push(
      `内部审稿结论为 ${task.draftInspectionReport.overallDecision}，评分 ${task.draftInspectionReport.score}。`
    );
  } else {
    reasons.push("缺少内部审稿报告，裁判不得直接通过。");
  }

  if (hasDraftInspectionIssue(task, "taxonomy_error", "high")) {
    reasons.push("内部审稿仍发现高风险技术分类错误。");
  }

  if (hasDraftInspectionIssue(task, "unverified_product_status", "high")) {
    reasons.push("内部审稿仍发现高风险未核验产品型号或产品状态。");
  }

  if (countRiskWords(task.draftContent) > 8) {
    reasons.push("正文中不确定性表达过多，需要集中移入“信息边界与待核验项”。");
  }

  if (hasUnsupportedClaims(task)) {
    reasons.push("数据官或事实台账仍存在无来源支撑陈述。");
  }

  if (hasMissingBoundaryWithUnverifiedContent(task)) {
    reasons.push("正文存在未核验内容，但缺少“信息边界与待核验项”。");
  }

  return reasons;
}

function buildRevisionSuggestions(task: ArticleTask, draftLength: number) {
  const report = task.dataCheckReport;
  const suggestions = [
    ...(report?.mandatoryRevisions ?? []),
    ...(report?.manualVerificationChecklist ?? [])
  ];

  if (draftLength < 2800) {
    suggestions.push("补足企业案例、产业链影响和商业化判断，使正式稿接近 3000 字以上。");
  }

  if (hasCGradeCoreRisk(task)) {
    suggestions.push("保留产业观察判断，但把官方确认、订单落地、量产坐实、财务影响确定等强表述改为公开化媒体表达。");
  }

  if (task.techTaxonomyReport?.issues.length) {
    suggestions.push(
      ...task.techTaxonomyReport.issues.map(
        (issue) => `技术校对：${issue.term} - ${issue.recommendation}`
      )
    );
  }

  if (task.ruleGuardReport?.violations.length) {
    suggestions.push(
      ...task.ruleGuardReport.violations.map(
        (violation) => `规则闸门：${violation.reason} 建议改为：${violation.rewrite}`
      )
    );
  }

  if (task.draftInspectionReport?.issues.length) {
    suggestions.push(
      ...task.draftInspectionReport.issues.map(
        (issue) => `内部审稿：${issue.reason} 建议：${issue.fixInstruction}`
      )
    );
  }

  if (countRiskWords(task.draftContent) > 8) {
    suggestions.push("减少正文中的“据称/线索显示/待核验”等表达，把不确定性集中到文末边界区。");
  }

  if (hasMissingBoundaryWithUnverifiedContent(task)) {
    suggestions.push("补充“信息边界与待核验项”，并把未核验数据、型号、市场份额和争议分类移入该部分。");
  }

  if (!suggestions.length) {
    suggestions.push("进入人工终审，确认外部链接、公告原文和关键数据后发布。");
  }

  return Array.from(new Set(suggestions));
}

function getJudgeStatus(
  task: ArticleTask,
  passed: boolean,
  revisionCount: number
): ArticleTask["status"] {
  if (passed) {
    return "passed";
  }
  if (hasDraftInspectionIssue(task, "taxonomy_error", "high")) {
    return "rejected";
  }
  if (hasDraftInspectionIssue(task, "unverified_product_status", "high")) {
    return "manual_review";
  }
  if (
    hasDraftInspectionType(task, "hedging_overuse") ||
    hasDraftInspectionType(task, "structure_repetition")
  ) {
    return task.draftInspectionReport?.overallDecision === "rewrite_required"
      ? "rejected"
      : "manual_review";
  }
  if (task.draftInspectionReport?.overallDecision !== "pass") {
    return task.draftInspectionReport?.overallDecision === "manual_review"
      ? "manual_review"
      : "rejected";
  }
  if (task.ruleGuardReport?.decision === "rejected") {
    return "rejected";
  }
  if (task.ruleGuardReport?.decision === "manual_review") {
    return "manual_review";
  }
  if (task.ruleGuardReport?.decision === "rewrite_required") {
    return "rejected";
  }
  if (hasHardRejectRisk(task)) {
    return "rejected";
  }
  if (
    task.publicationReadiness === "requires_manual_verification" ||
    requiresManualRiskReview(task) ||
    revisionCount >= 2
  ) {
    return "manual_review";
  }
  return "rejected";
}

function hasHardRejectRisk(task: ArticleTask) {
  return (
    hasUnsupportedClaims(task) ||
    !task.draftInspectionReport ||
    task.draftInspectionReport.overallDecision === "rejected" ||
    hasDraftInspectionIssue(task, "taxonomy_error", "high") ||
    task.ruleGuardReport?.decision === "rejected" ||
    task.publicationReadiness === "blocked_by_data_risk" ||
    task.techTaxonomyReport?.overallRiskLevel === "high" ||
    hasCGradeCoreRisk(task)
  );
}

function requiresManualRiskReview(task: ArticleTask) {
  return (
    task.draftInspectionReport?.overallDecision === "manual_review" ||
    task.draftInspectionReport?.overallDecision === "rewrite_required" ||
    hasDraftInspectionIssue(task, "unverified_product_status", "high") ||
    hasDraftInspectionType(task, "hedging_overuse") ||
    hasDraftInspectionType(task, "structure_repetition") ||
    task.ruleGuardReport?.decision === "manual_review" ||
    task.ruleGuardReport?.decision === "rewrite_required" ||
    task.techTaxonomyReport?.manualReviewRequired === true ||
    countRiskWords(task.draftContent) > 8 ||
    hasRepeatedConclusions(task.draftContent)
  );
}

function hasDraftInspectionIssue(
  task: ArticleTask,
  type: NonNullable<ArticleTask["draftInspectionReport"]>["issues"][number]["type"],
  severity: NonNullable<ArticleTask["draftInspectionReport"]>["issues"][number]["severity"]
) {
  return task.draftInspectionReport?.issues.some(
    (issue) => issue.type === type && issue.severity === severity
  ) ?? false;
}

function hasDraftInspectionType(
  task: ArticleTask,
  type: NonNullable<ArticleTask["draftInspectionReport"]>["issues"][number]["type"]
) {
  return task.draftInspectionReport?.issues.some(
    (issue) => issue.type === type
  ) ?? false;
}

function hasUnsupportedClaims(task: ArticleTask) {
  return (
    (task.dataCheckReport?.blockedClaimsCount ?? 0) > 0 ||
    (task.factLedger?.unsupportedClaimIds.length ?? 0) > 0
  );
}

function hasCGradeCoreRisk(task: ArticleTask) {
  const cClaims = task.factLedger?.claims.filter(
    (claim) =>
      claim.sourceGrade === "C" &&
      (claim.status === "supported" || claim.status === "partially_supported")
  ) ?? [];
  if (!cClaims.length) {
    return false;
  }
  const leadAndTitle = `${task.draftTitle}\n${task.draftContent.split("\n\n").slice(0, 3).join("\n")}`;
  return cClaims.some((claim) => leadAndTitle.includes(claim.claim.slice(0, 20)));
}

function countRiskWords(content: string) {
  const matches = content.match(/素材显示|线索显示|据称|有报道指出|待核验|仍待确认|有待确认|尚未确认/g);
  return matches?.length ?? 0;
}

function hasRepeatedConclusions(content: string) {
  const sentences = content
    .split(/[。！？\n]/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 18);
  const seen = new Set<string>();
  for (const sentence of sentences) {
    const key = sentence.slice(0, 24);
    if (seen.has(key)) {
      return true;
    }
    seen.add(key);
  }
  return false;
}

function hasMissingBoundaryWithUnverifiedContent(task: ArticleTask) {
  const hasUnverified =
    (task.factLedger?.unsupportedClaimIds.length ?? 0) > 0 ||
    task.factualWarnings.length > 0 ||
    countRiskWords(task.draftContent) > 0;
  if (!hasUnverified) {
    return false;
  }
  return !/信息边界|待核验项|信息边界与待核验项/.test(task.draftContent);
}
