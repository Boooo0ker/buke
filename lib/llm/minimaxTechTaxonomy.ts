import { z } from "zod";
import { createMiniMaxJsonCompletion } from "@/lib/llm/minimaxClient";
import {
  buildXinshiyeTechTaxonomyUserPrompt,
  xinshiyeTechTaxonomySystemPrompt
} from "@/lib/prompts/xinshiyeTechTaxonomyPrompt";
import type {
  DataCheckReport,
  FactLedgerReport,
  SourceDocument,
  TechTaxonomyReport
} from "@/lib/types/article";

const issueSchema = z.object({
  id: z.string().catch("tech-unknown"),
  term: z.string().catch(""),
  issue: z.string().catch(""),
  category: z.enum([
    "technology_classification",
    "product_model",
    "architecture_name",
    "performance_data",
    "vendor_term",
    "other"
  ]).catch("other"),
  riskLevel: z.enum(["low", "medium", "high"]).catch("medium"),
  evidence: z.string().optional(),
  recommendation: z.string().catch("")
});

const reportSchema = z.object({
  overallRiskLevel: z.enum(["low", "medium", "high"]).catch("medium"),
  manualReviewRequired: z.boolean().catch(true),
  summary: z.string().catch(""),
  issues: z.array(issueSchema).catch([])
});

export async function checkTechTaxonomyWithMiniMax(input: {
  draftTitle: string;
  draftContent: string;
  sourceDocuments: SourceDocument[];
  factLedger?: FactLedgerReport;
  dataCheckReport?: DataCheckReport;
}) {
  const completion = await createMiniMaxJsonCompletion({
    agentKind: "techTaxonomyChecker",
    systemPrompt: xinshiyeTechTaxonomySystemPrompt,
    userPrompt: buildXinshiyeTechTaxonomyUserPrompt(input),
    temperature: 0.2
  });
  const parsed = reportSchema.parse(JSON.parse(completion.jsonText));
  const hasHighRisk = parsed.issues.some((issue) => issue.riskLevel === "high");
  const report: TechTaxonomyReport = {
    checkedAt: new Date().toISOString(),
    overallRiskLevel: hasHighRisk ? "high" : parsed.overallRiskLevel,
    manualReviewRequired: parsed.manualReviewRequired || hasHighRisk,
    summary: parsed.summary,
    issues: parsed.issues.map((issue, index) => ({
      ...issue,
      id: issue.id || `tech-${index + 1}`
    }))
  };

  return { report, model: completion.model };
}
