import { z } from "zod";
import { createMiniMaxJsonCompletion } from "@/lib/llm/minimaxClient";
import {
  buildXinshiyeScoutUserPrompt,
  xinshiyeScoutSystemPrompt
} from "@/lib/prompts/xinshiyeScoutPrompt";
import type { MaterialAssessment } from "@/lib/types/article";

const verificationStatusSchema = z.enum([
  "unverified",
  "material_supported",
  "requires_external_verification"
]).catch("requires_external_verification");
const stringArraySchema = z.array(z.string()).catch([]);

const materialAssessmentSchema = z.object({
  summary: z.string().catch(""),
  keyEvent: z.string().catch(""),
  companiesMentioned: stringArraySchema,
  productsOrTechnologies: stringArraySchema,
  facts: z.array(
    z.object({
      id: z.string().catch("fact-unknown"),
      claim: z.string().catch(""),
      evidenceQuote: z.string().catch(""),
      category: z.enum([
        "company",
        "product",
        "technology",
        "market",
        "finance",
        "time",
        "event",
        "other"
      ]).catch("other"),
      verificationStatus: verificationStatusSchema,
      canBeUsedInArticle: z.boolean().catch(false),
      note: z.string().catch("")
    })
  ).catch([]),
  sources: z.array(
    z.object({
      id: z.string().catch("source-unknown"),
      sourceName: z.string().catch("用户提供素材"),
      sourceType: z.enum([
        "user_material",
        "named_media",
        "company_announcement",
        "unknown"
      ]).catch("unknown"),
      publishedAt: z.string().optional(),
      url: z.string().optional(),
      explicitlyProvided: z.boolean().catch(false),
      verificationStatus: verificationStatusSchema,
      note: z.string().catch("")
    })
  ).catch([]),
  missingInformation: stringArraySchema,
  riskWarnings: stringArraySchema,
  enoughForArticlePlanning: z.boolean().catch(false)
});

export async function assessMaterialWithMiniMax(rawMaterial: string) {
  const completion = await createMiniMaxJsonCompletion({
    agentKind: "scout",
    systemPrompt: xinshiyeScoutSystemPrompt,
    userPrompt: buildXinshiyeScoutUserPrompt(rawMaterial),
    temperature: 0.2
  });

  try {
    return {
      assessment: materialAssessmentSchema.parse(
        JSON.parse(completion.jsonText)
      ) satisfies MaterialAssessment,
      model: completion.model
    };
  } catch {
    throw new Error("MiniMax 情报员返回内容无法解析为素材结构，请重新生成。");
  }
}
