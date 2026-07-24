import { z } from "zod";
import { createMiniMaxJsonCompletion } from "@/lib/llm/minimaxClient";
import {
  buildXinshiyeFactLedgerUserPrompt,
  xinshiyeFactLedgerSystemPrompt
} from "@/lib/prompts/xinshiyeFactLedgerPrompt";
import type {
  FactLedgerClaim,
  FactLedgerReport,
  MaterialAssessment,
  SourceDocument
} from "@/lib/types/article";

const claimSchema = z.object({
  id: z.string().catch("claim-unknown"),
  claim: z.string().catch(""),
  sourceGrade: z.enum(["A", "B", "C", "D", "unknown"]).catch("unknown"),
  sourceType: z.enum([
    "company_announcement",
    "media_report",
    "financial_report",
    "interview_transcript",
    "user_material",
    "other",
    "model_inference",
    "unknown"
  ]).catch("unknown"),
  sourceDocumentId: z.string().optional(),
  evidence: z.string().catch(""),
  status: z.enum([
    "supported",
    "partially_supported",
    "unsupported",
    "inference",
    "conflicting"
  ]).catch("unsupported"),
  allowedWording: z.string().catch(""),
  forbiddenWording: z.string().catch(""),
  riskLevel: z.enum(["low", "medium", "high"]).catch("medium")
});

const reportSchema = z.object({
  summary: z.string().catch(""),
  claims: z.array(claimSchema).catch([]),
  informationBoundary: z.array(z.string()).catch([])
});

export async function buildFactLedgerWithMiniMax(input: {
  rawMaterial: string;
  materialAssessment?: MaterialAssessment;
  sourceDocuments: SourceDocument[];
}) {
  const completion = await createMiniMaxJsonCompletion({
    agentKind: "factLedger",
    systemPrompt: xinshiyeFactLedgerSystemPrompt,
    userPrompt: buildXinshiyeFactLedgerUserPrompt(input),
    temperature: 0.2
  });

  const parsed = reportSchema.parse(JSON.parse(completion.jsonText));
  const claims = normalizeClaims(parsed.claims);
  const report: FactLedgerReport = {
    generatedAt: new Date().toISOString(),
    summary: parsed.summary,
    claims,
    usableClaimIds: claims
      .filter((claim) =>
        claim.status === "supported" ||
        claim.status === "partially_supported" ||
        claim.status === "inference"
      )
      .map((claim) => claim.id),
    unsupportedClaimIds: claims
      .filter((claim) => claim.status === "unsupported" || claim.status === "conflicting")
      .map((claim) => claim.id),
    informationBoundary: parsed.informationBoundary
  };

  return { report, model: completion.model };
}

function normalizeClaims(claims: z.infer<typeof claimSchema>[]): FactLedgerClaim[] {
  return claims.map((claim, index) => ({
    ...claim,
    id: claim.id || `claim-${index + 1}`,
    status: claim.sourceGrade === "C" && claim.status === "supported"
      ? "partially_supported"
      : claim.status,
    riskLevel: claim.sourceGrade === "C" && claim.riskLevel === "low"
      ? "medium"
      : claim.riskLevel
  }));
}
