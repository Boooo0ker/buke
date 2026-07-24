import {
  generateRevisedArticle,
  generateRevisionSuggestion,
  type RevisionAction,
  type RevisionGenerationInput
} from "@/lib/llm/minimaxRevision";

export async function runRevisionAgent(input: RevisionGenerationInput) {
  if (input.action === "suggest") {
    return generateRevisionSuggestion(input);
  }

  return generateRevisedArticle({
    ...input,
    action: "create_version" satisfies RevisionAction
  });
}
