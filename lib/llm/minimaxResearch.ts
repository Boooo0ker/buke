import { z } from "zod";
import { createMiniMaxJsonCompletion } from "@/lib/llm/minimaxClient";
import {
  buildXinshiyeResearchUserPrompt,
  xinshiyeResearchSystemPrompt
} from "@/lib/prompts/xinshiyeResearchPrompt";
import type {
  ArticleTask,
  DataCheckReport,
  ExternalSourceCandidate,
  ResearchGap,
  ResearchReview,
  SourceDocument
} from "@/lib/types/article";

const researchReviewSchema = z.object({
  sessionId: z.string(),
  summary: z.string().catch(""),
  searchedGaps: z.array(z.any()).catch([]),
  candidates: z.array(z.any()).catch([]),
  recommendedCandidateIds: z.array(z.string()).catch([]),
  unresolvedGaps: z.array(z.any()).catch([]),
  conflictWarnings: z.array(z.string()).catch([]),
  nextAction: z
    .enum([
      "select_sources_to_adopt",
      "no_reliable_source_found",
      "provide_more_manual_material"
    ])
    .catch("select_sources_to_adopt")
});

export async function analyzeResearchResults(input: {
  task: ArticleTask;
  sourceDocuments: SourceDocument[];
  dataCheckReport?: DataCheckReport;
  gaps: ResearchGap[];
  candidates: ExternalSourceCandidate[];
  sessionId: string;
}): Promise<ResearchReview> {
  const completion = await createMiniMaxJsonCompletion({
    agentKind: "dataChecker",
    systemPrompt: xinshiyeResearchSystemPrompt,
    userPrompt: buildXinshiyeResearchUserPrompt(input),
    temperature: 0.3
  });

  try {
    const parsed = researchReviewSchema.parse(JSON.parse(completion.jsonText));

    return {
      sessionId: input.sessionId,
      summary: parsed.summary,
      searchedGaps: input.gaps,
      candidates: input.candidates,
      recommendedCandidateIds: parsed.recommendedCandidateIds.filter((id) =>
        input.candidates.some((c) => c.id === id)
      ),
      unresolvedGaps: parsed.unresolvedGaps as ResearchGap[],
      conflictWarnings: parsed.conflictWarnings,
      nextAction: parsed.nextAction
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "未知解析错误";
    throw new Error(`研究分析返回内容无法解析: ${errorMessage}。请重新执行。`);
  }
}
