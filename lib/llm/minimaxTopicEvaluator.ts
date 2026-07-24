import { z } from "zod";
import { createMiniMaxJsonCompletion } from "@/lib/llm/minimaxClient";
import {
  buildXinshiyeTopicEvaluatorUserPrompt,
  xinshiyeTopicEvaluatorSystemPrompt
} from "@/lib/prompts/xinshiyeTopicEvaluatorPrompt";
import type {
  TopicCategory,
  TopicPlatformSuitability,
  TopicScanConfig,
  TopicScoreBreakdown,
  TopicSource
} from "@/lib/types/topicPool";

const topicCategorySchema = z.enum([
  "ai_chip",
  "memory_hbm",
  "advanced_packaging",
  "foundry",
  "equipment_materials",
  "eda_ip",
  "automotive_chip",
  "fundraising_listing",
  "earnings_orders",
  "policy_supply_chain",
  "other"
]);

const platformSchema = z.enum([
  "wechat_article",
  "wechat_video",
  "breaking_news",
  "business_lead"
]);

const scoreSchema = z.object({
  timeliness: z.number().min(0).max(15).catch(0),
  industryImpact: z.number().min(0).max(20).catch(0),
  communicationHook: z.number().min(0).max(15).catch(0),
  readerRelevance: z.number().min(0).max(15).catch(0),
  titleAndVideoPotential: z.number().min(0).max(10).catch(0),
  dataCompleteness: z.number().min(0).max(10).catch(0),
  chinaSupplyChainAngle: z.number().min(0).max(10).catch(0),
  businessValue: z.number().min(0).max(5).catch(0),
  totalScore: z.number().min(0).max(100).catch(0),
  scoreReason: z.array(z.string()).catch([]),
  scoreWarnings: z.array(z.string()).catch([])
});

const candidateSchema = z.object({
  eventClusterKey: z.string().min(1),
  sourceIds: z.array(z.string()).min(1),
  category: topicCategorySchema.catch("other"),
  headline: z.string().min(1),
  eventSummary: z.string().catch(""),
  companiesMentioned: z.array(z.string()).catch([]),
  productsOrTechnologies: z.array(z.string()).catch([]),
  publishedAt: z.string().catch(""),
  topicScore: scoreSchema,
  recommendedAngle: z.string().catch(""),
  proposedTitles: z.array(z.string()).catch([]),
  platformSuitability: z.array(platformSchema).catch(["wechat_article"]),
  factsAvailable: z.array(z.string()).catch([]),
  informationGaps: z.array(z.string()).catch([]),
  riskWarnings: z.array(z.string()).catch([])
});

const evaluatorSchema = z.object({
  candidates: z.array(candidateSchema).catch([])
});

export type EvaluatedTopicCandidate = {
  eventClusterKey: string;
  sourceIds: string[];
  category: TopicCategory;
  headline: string;
  eventSummary: string;
  companiesMentioned: string[];
  productsOrTechnologies: string[];
  publishedAt?: string;
  topicScore: TopicScoreBreakdown;
  recommendedAngle: string;
  proposedTitles: string[];
  platformSuitability: TopicPlatformSuitability[];
  factsAvailable: string[];
  informationGaps: string[];
  riskWarnings: string[];
};

export async function evaluateTopicCandidates(input: {
  scanSessionId: string;
  config: TopicScanConfig;
  queryPlan: string[];
  sources: TopicSource[];
}): Promise<EvaluatedTopicCandidate[]> {
  const completion = await createMiniMaxJsonCompletion({
    agentKind: "topicEvaluator",
    systemPrompt: xinshiyeTopicEvaluatorSystemPrompt,
    userPrompt: buildXinshiyeTopicEvaluatorUserPrompt(input),
    temperature: 0.25
  });

  try {
    const parsed = evaluatorSchema.parse(JSON.parse(completion.jsonText));
    return parsed.candidates.map((candidate) => ({
      ...candidate,
      publishedAt: candidate.publishedAt || undefined,
      topicScore: normalizeScore(candidate.topicScore)
    }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "未知解析错误";
    throw new Error(`选题评估返回内容无法解析: ${message}。请重新扫描。`);
  }
}

function normalizeScore(score: TopicScoreBreakdown): TopicScoreBreakdown {
  const total =
    score.timeliness +
    score.industryImpact +
    score.communicationHook +
    score.readerRelevance +
    score.titleAndVideoPotential +
    score.dataCompleteness +
    score.chinaSupplyChainAngle +
    score.businessValue;

  return {
    ...score,
    totalScore: Math.max(0, Math.min(100, Math.round(total)))
  };
}
