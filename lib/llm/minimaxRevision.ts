import { z } from "zod";
import { createMiniMaxJsonCompletion } from "@/lib/llm/minimaxClient";
import {
  buildXinshiyeRevisionUserPrompt,
  xinshiyeRevisionSystemPrompt
} from "@/lib/prompts/xinshiyeRevisionPrompt";
import type {
  DataCheckReport,
  EditorialBrief,
  FreshnessCheckConfig,
  HermesStyleContext,
  MaterialAssessment,
  SourceDocument
} from "@/lib/types/article";

const revisionSuggestionSchema = z.object({
  assistantReply: z.string(),
  suggestedChanges: z.array(z.string()).catch([]),
  blockedRequests: z.array(z.string()).catch([]),
  requiresNewSourceMaterial: z.boolean().catch(false)
});

const revisionVersionSchema = z.object({
  assistantReply: z.string(),
  changeSummary: z.array(z.string()).catch([]),
  modifiedSections: z.array(z.string()).catch([]),
  blockedRequests: z.array(z.string()).catch([]),
  requiresNewSourceMaterial: z.boolean().catch(false),
  revisedArticle: z.object({
    title: z.string().catch("未命名修改稿"),
    lead: z.string().catch(""),
    outline: z.array(z.string()).catch([]),
    body: z.string().catch(""),
    conclusion: z.string().catch(""),
    writingNotes: z.array(z.string()).catch([]),
    factualWarnings: z.array(z.string()).catch([])
  })
});

export type RevisionAction = "suggest" | "create_version";

export type RevisionSuggestionOutput = z.infer<typeof revisionSuggestionSchema>;

export type RevisionVersionOutput = z.infer<typeof revisionVersionSchema> & {
  generatedBy: "minimax";
  model: string;
};

export type RevisionGenerationInput = {
  taskId: string;
  baseVersionId: string;
  baseVersion: {
    title: string;
    lead: string;
    outline: string[];
    body: string;
    conclusion: string;
  };
  instruction: string;
  recentMessages: { role: string; action: string; content: string }[];
  materialAssessment?: MaterialAssessment;
  editorialBrief?: EditorialBrief;
  sourceDocuments: SourceDocument[];
  dataCheckReport?: DataCheckReport;
  hermesStyleContext?: HermesStyleContext;
  freshnessCheckConfig: FreshnessCheckConfig;
  action: RevisionAction;
};

export async function generateRevisionSuggestion(
  input: RevisionGenerationInput
): Promise<RevisionSuggestionOutput> {
  const completion = await createMiniMaxJsonCompletion({
    agentKind: "revision",
    systemPrompt: xinshiyeRevisionSystemPrompt,
    userPrompt: buildXinshiyeRevisionUserPrompt(input),
    temperature: 0.35
  });

  try {
    return revisionSuggestionSchema.parse(JSON.parse(completion.jsonText));
  } catch {
    throw new Error("Revision Agent 返回内容无法解析，请重新发送修改要求。");
  }
}

export async function generateRevisedArticle(
  input: RevisionGenerationInput
): Promise<RevisionVersionOutput> {
  const completion = await createMiniMaxJsonCompletion({
    agentKind: "revision",
    systemPrompt: xinshiyeRevisionSystemPrompt,
    userPrompt: buildXinshiyeRevisionUserPrompt(input),
    temperature: 0.45
  });

  try {
    const raw = JSON.parse(completion.jsonText) as unknown;
    const normalized = normalizeRevisionVersionPayload(raw);
    const parsed = revisionVersionSchema.parse(normalized);
    if (!parsed.revisedArticle.body.trim()) {
      throw new Error("missing body");
    }

    return {
      ...parsed,
      generatedBy: "minimax",
      model: completion.model
    };
  } catch {
    throw new Error("Revision Agent 返回内容无法解析，请重新发送修改要求。");
  }
}

function normalizeRevisionVersionPayload(value: unknown) {
  if (typeof value !== "object" || value === null) {
    return value;
  }

  const record = value as Record<string, unknown>;
  const nestedArticle =
    record.revisedArticle ?? record.article ?? record.revisedDraft;

  if (nestedArticle) {
    return record;
  }

  return {
    assistantReply:
      typeof record.assistantReply === "string"
        ? record.assistantReply
        : "已根据要求完成修改。",
    changeSummary: Array.isArray(record.changeSummary)
      ? record.changeSummary
      : [],
    modifiedSections: Array.isArray(record.modifiedSections)
      ? record.modifiedSections
      : [],
    blockedRequests: Array.isArray(record.blockedRequests)
      ? record.blockedRequests
      : [],
    requiresNewSourceMaterial: record.requiresNewSourceMaterial === true,
    revisedArticle: {
      title: record.title,
      lead: record.lead,
      outline: record.outline,
      body: record.body ?? record.content,
      conclusion: record.conclusion,
      writingNotes: record.writingNotes,
      factualWarnings: record.factualWarnings
    }
  };
}
