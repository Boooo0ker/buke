import { z } from "zod";
import { createMiniMaxJsonCompletion } from "@/lib/llm/minimaxClient";
import {
  buildXinshiyeEditorUserPrompt,
  xinshiyeEditorSystemPrompt
} from "@/lib/prompts/xinshiyeEditorPrompt";
import type {
  EditorialBrief,
  FactLedgerReport,
  KnowledgeVaultContext,
  MaterialAssessment
} from "@/lib/types/article";

const editorialBriefSchema = z.object({
  recommendedToWrite: z.boolean().catch(false),
  reason: z.string().catch("素材不足以支撑可靠成稿。"),
  articleMode: z.enum([
    "verified_news",
    "signal_observation",
    "industry_analysis",
    "tech_explainer",
    "company_profile",
    "sales_lead_brief"
  ]).catch("signal_observation"),
  confidenceLevel: z.enum(["high", "medium", "low"]).catch("medium"),
  publishLabel: z.string().catch("产业观察"),
  selectedAngle: z.string().catch(""),
  targetAudience: z.string().catch(""),
  contentPositioning: z.string().catch(""),
  coreQuestion: z.string().catch(""),
  supportedClaims: z.array(z.string()).catch([]),
  claimsToAvoid: z.array(z.string()).catch([]),
  additionalResearchNeeded: z.array(z.string()).catch([]),
  proposedTitles: z.array(z.string()).catch([]),
  suggestedOutline: z.array(z.string()).catch([]),
  writingTone: z.string().catch("专业、克制、产业分析向")
});

export async function planArticleWithMiniMax({
  rawMaterial,
  materialAssessment,
  factLedger,
  knowledgeVaultContext
}: {
  rawMaterial: string;
  materialAssessment: MaterialAssessment;
  factLedger?: FactLedgerReport;
  knowledgeVaultContext?: KnowledgeVaultContext;
}) {
  const completion = await createMiniMaxJsonCompletion({
    agentKind: "editor",
    systemPrompt: xinshiyeEditorSystemPrompt,
    userPrompt: buildXinshiyeEditorUserPrompt({
      rawMaterial,
      materialAssessment,
      factLedger,
      knowledgeVaultContext
    }),
    temperature: 0.45
  });

  try {
    return {
      editorialBrief: editorialBriefSchema.parse(
        JSON.parse(completion.jsonText)
      ) satisfies EditorialBrief,
      model: completion.model
    };
  } catch {
    throw new Error("MiniMax 总编返回内容无法解析为选题简报，请重新生成。");
  }
}
