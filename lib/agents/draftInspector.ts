import { z } from "zod";
import { createMiniMaxJsonCompletion } from "@/lib/llm/minimaxClient";
import {
  buildDraftInspectorUserPrompt,
  draftInspectorSystemPrompt
} from "@/lib/prompts/draftInspector";
import type {
  ArticleTask,
  DraftInspectionReport
} from "@/lib/types/article";

const issueSchema = z.object({
  type: z.enum([
    "taxonomy_error",
    "unverified_product_status",
    "unsupported_data",
    "overclaim",
    "source_boundary",
    "style_quality",
    "structure_repetition",
    "hedging_overuse",
    "ai_like_expression"
  ]).catch("style_quality"),
  severity: z.enum(["low", "medium", "high"]).catch("medium"),
  span: z.string().catch(""),
  reason: z.string().catch(""),
  fixInstruction: z.string().catch(""),
  shouldMoveToInfoBoundary: z.boolean().catch(false)
});

const inspectionSchema = z.object({
  overallDecision: z.enum([
    "pass",
    "rewrite_required",
    "manual_review",
    "rejected"
  ]).catch("manual_review"),
  score: z.number().min(0).max(100).catch(60),
  issues: z.array(issueSchema).catch([])
});

export type DraftInspectorResult = {
  summary: string;
  output: string;
  draftInspectionReport: DraftInspectionReport;
  generationModel?: string;
};

export async function runDraftInspector(
  task: ArticleTask,
  inspectedVersion: DraftInspectionReport["inspectedVersion"]
): Promise<DraftInspectorResult> {
  const completion = await createMiniMaxJsonCompletion({
    agentKind: "draftInspector",
    systemPrompt: draftInspectorSystemPrompt,
    userPrompt: buildDraftInspectorUserPrompt({
      writerDraft: task.draftContent,
      scoutResult: task.materialAssessment,
      editorBrief: task.editorialBrief,
      sourceDocuments: task.sourceDocuments,
      articleMode: task.articleMode
    }),
    temperature: 0.2
  });
  const parsed = parseInspectionJson(completion.jsonText);
  const report: DraftInspectionReport = {
    inspectedAt: new Date().toISOString(),
    inspectedVersion,
    overallDecision: parsed.overallDecision,
    score: parsed.score,
    issues: parsed.issues
  };

  return {
    draftInspectionReport: report,
    generationModel: completion.model,
    summary: `内部审稿完成：${report.overallDecision}，评分 ${report.score}，问题 ${report.issues.length} 条。`,
    output: [
      `模型：${completion.model}`,
      `审稿版本：${inspectedVersion}`,
      `结论：${report.overallDecision}`,
      `评分：${report.score}`,
      "问题：",
      ...(report.issues.length
        ? report.issues.map(
            (issue) =>
              `- [${issue.severity}] ${issue.type}：${issue.reason}；建议：${issue.fixInstruction}`
          )
        : ["- 暂无"])
    ].join("\n")
  };
}

function parseInspectionJson(jsonText: string): z.infer<typeof inspectionSchema> {
  try {
    return inspectionSchema.parse(JSON.parse(jsonText));
  } catch (firstError) {
    try {
      const repaired = jsonText
        .replace(/,\s*([}\]])/g, "$1")
        .replace(/[“”]/g, "\"")
        .replace(/[‘’]/g, "'");
      return inspectionSchema.parse(JSON.parse(repaired));
    } catch {
      const message =
        firstError instanceof Error ? firstError.message : "未知解析错误";
      return {
        overallDecision: "manual_review",
        score: 60,
        issues: [
          {
            type: "style_quality",
            severity: "medium",
            span: "",
            reason: `内部审稿模型返回了不完整 JSON，系统无法读取结构化审稿意见：${message}`,
            fixInstruction:
              "请编辑人工查看 Writer 初稿，或重新执行内部审稿步骤。",
            shouldMoveToInfoBoundary: false
          }
        ]
      };
    }
  }
}
