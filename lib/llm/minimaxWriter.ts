import { z } from "zod";
import { createMiniMaxJsonCompletion } from "@/lib/llm/minimaxClient";
import {
  buildXinshiyeWriterUserPrompt,
  xinshiyeWriterSystemPrompt
} from "@/lib/prompts/xinshiyeWriterPrompt";
import type {
  WriterGenerationInput,
  WriterGenerationOutput
} from "@/lib/llm/types";

const writerResponseSchema = z.object({
  title: z.string().min(1),
  lead: z.string().min(1),
  outline: z.array(z.string().min(1)).min(1),
  body: z.string().min(1),
  conclusion: z.string().min(1),
  insights: z.array(z.string().min(1)).min(3).max(3),
  writingNotes: z.array(z.string()).default([]),
  factualWarnings: z.array(z.string()).default([])
});

export async function generateMiniMaxWriterDraft(
  input: WriterGenerationInput
): Promise<WriterGenerationOutput> {
  const completion = await createMiniMaxJsonCompletion({
    agentKind: "writer",
    systemPrompt: xinshiyeWriterSystemPrompt,
    userPrompt: buildXinshiyeWriterUserPrompt(input),
    temperature: 0.7
  });
  const parsed = parseWriterJson(completion.jsonText);

  return {
    ...parsed,
    generatedBy: "minimax",
    model: completion.model
  };
}

function parseWriterJson(content: string) {
  try {
    return writerResponseSchema.parse(JSON.parse(content));
  } catch {
    throw new Error("MiniMax 返回内容无法解析为文章结构，请重新生成。");
  }
}
