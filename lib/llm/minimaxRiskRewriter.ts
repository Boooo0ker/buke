import { z } from "zod";
import { createMiniMaxJsonCompletion } from "@/lib/llm/minimaxClient";
import {
  buildRiskRewriterUserPrompt,
  riskRewriterSystemPrompt
} from "@/lib/prompts/riskRewriter";
import type {
  DraftInspectionReport,
  DataCheckReport,
  RiskRewriteReport,
  EditorialBrief,
  SourceDocument
} from "@/lib/types/article";

const rewriteSchema = z.object({
  title: z.string().catch(""),
  body: z.string().catch(""),
  changes: z.array(
    z.object({
      original: z.string().catch(""),
      revised: z.string().catch(""),
      reason: z.string().catch("")
    })
  ).catch([]),
  remainingRisks: z.array(z.string()).catch([])
});

export async function rewriteRiskyDraftWithMiniMax(input: {
  writerDraft: string;
  draftInspectionReport: DraftInspectionReport;
  editorBrief?: EditorialBrief;
  sourceDocuments: SourceDocument[];
  dataCheckReport?: DataCheckReport;
}) {
  const completion = await createMiniMaxJsonCompletion({
    agentKind: "riskRewriter",
    systemPrompt: riskRewriterSystemPrompt,
    userPrompt: buildRiskRewriterUserPrompt(input),
    temperature: 0.25
  });
  const parsed = rewriteSchema.parse(JSON.parse(completion.jsonText));
  const body = sanitizeInternalAttribution(parsed.body || input.writerDraft);
  const report: RiskRewriteReport = {
    rewrittenAt: new Date().toISOString(),
    changed: parsed.changes.length > 0 || body !== input.writerDraft,
    summary: parsed.changes.length
      ? `风险改写完成，调整 ${parsed.changes.length} 处。`
      : "风险改写完成，未返回具体变更项。",
    revisedTitle: parsed.title || undefined,
    riskRewrittenArticleVersion: body,
    revisedContent: body,
    factualWarnings: parsed.remainingRisks,
    movedToBoundary: input.draftInspectionReport.issues
      .filter((issue) => issue.shouldMoveToInfoBoundary)
      .map((issue) => issue.span || issue.reason)
      .filter(Boolean),
    paragraphRisks: [],
    changes: parsed.changes,
    remainingRisks: parsed.remainingRisks
  };

  return { report, model: completion.model };
}

function sanitizeInternalAttribution(content: string) {
  return content
    .replace(/据材料口径/g, "从现有资料看")
    .replace(/据材料/g, "从现有资料看")
    .replace(/据来源文本/g, "公开资料显示")
    .replace(/据用户提供资料/g, "公开资料显示")
    .replace(/根据上传文件/g, "从现有资料看")
    .replace(/素材显示/g, "相关资料提及")
    .replace(/来源文本显示/g, "公开资料显示")
    .replace(/用户素材显示/g, "相关资料提及")
    .replace(/C\s*级信源/g, "相关资料")
    .replace(/C\s*级线索/g, "相关资料")
    .replace(/文章工坊判断/g, "从现有信息看");
}
