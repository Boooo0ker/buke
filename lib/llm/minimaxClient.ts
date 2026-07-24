import OpenAI from "openai";
import {
  getEnvLlmSettings,
  readRuntimeLlmSettings,
  type RuntimeLlmSettings
} from "@/lib/llm/runtimeSettings";

const DEFAULT_MINIMAX_BASE_URL = "https://api.minimaxi.com/v1";
const DEFAULT_MINIMAX_MODEL = "MiniMax-M2.7";
const DEFAULT_LLM_PROVIDER = "MiniMax";
const PROVIDER_DEFAULTS: Record<string, { baseURL: string; model: string }> = {
  deepseek: {
    baseURL: "https://api.deepseek.com",
    model: "deepseek-v4-flash"
  },
  minimax: {
    baseURL: DEFAULT_MINIMAX_BASE_URL,
    model: DEFAULT_MINIMAX_MODEL
  }
};
const missingKeyValues = new Set([
  "",
  "MiniMax_API_Key",
  "your_minimax_api_key_here",
  "your_llm_api_key_here"
]);

export type MiniMaxAgentKind =
  | "scout"
  | "factLedger"
  | "editor"
  | "writer"
  | "draftInspector"
  | "dataChecker"
  | "techTaxonomyChecker"
  | "riskRewriter"
  | "revision"
  | "topicEvaluator";

export async function createMiniMaxJsonCompletion({
  agentKind,
  systemPrompt,
  userPrompt,
  temperature = 0.4
}: {
  agentKind: MiniMaxAgentKind;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}) {
  const config = await getLlmConfig(agentKind);

  if (missingKeyValues.has(config.apiKey.trim())) {
    throw new Error(
      "未配置 LLM API Key，请先在 .env.local 中配置 LLM_API_KEY，或继续使用 MINIMAX_API_KEY。"
    );
  }

  const client = new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseURL
  });
  const completion = await client.chat.completions.create({
    model: config.model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt }
    ],
    temperature
  });
  const content = completion.choices[0]?.message?.content ?? "";
  const jsonText = extractJsonObject(stripThinkBlocks(content));

  if (!jsonText) {
    console.error(`${config.provider} 原始返回内容:`, content);
    throw new Error(
      `${config.provider} 返回内容无法解析为 JSON。返回内容长度: ${content.length} 字符。请重新生成。`
    );
  }

  return {
    model: config.model,
    jsonText
  };
}

async function getLlmConfig(agentKind: MiniMaxAgentKind) {
  const runtimeSettings = await readRuntimeLlmSettings();
  const envSettings = getEnvLlmSettings();

  return {
    provider: runtimeSettings.provider || envSettings.provider || DEFAULT_LLM_PROVIDER,
    apiKey: runtimeSettings.apiKey || envSettings.apiKey || "",
    baseURL:
      runtimeSettings.baseURL ||
      envSettings.baseURL ||
      getProviderDefault(
        runtimeSettings.provider || envSettings.provider || DEFAULT_LLM_PROVIDER
      ).baseURL,
    model: getLlmModel(agentKind, runtimeSettings, envSettings)
  };
}

function getLlmModel(
  agentKind: MiniMaxAgentKind,
  runtimeSettings: RuntimeLlmSettings,
  envSettings: RuntimeLlmSettings
) {
  const writerModel =
    runtimeSettings.writerModel ||
    runtimeSettings.model ||
    envSettings.writerModel ||
    envSettings.model ||
    getProviderDefault(
      runtimeSettings.provider || envSettings.provider || DEFAULT_LLM_PROVIDER
    ).model;

  if (agentKind === "scout") {
    return runtimeSettings.scoutModel || envSettings.scoutModel || writerModel;
  }

  if (agentKind === "editor") {
    return runtimeSettings.editorModel || envSettings.editorModel || writerModel;
  }

  if (agentKind === "dataChecker") {
    return runtimeSettings.dataCheckerModel || envSettings.dataCheckerModel || writerModel;
  }

  if (agentKind === "draftInspector") {
    return runtimeSettings.dataCheckerModel || envSettings.dataCheckerModel || writerModel;
  }

  if (agentKind === "factLedger") {
    return runtimeSettings.dataCheckerModel || envSettings.dataCheckerModel || writerModel;
  }

  if (agentKind === "techTaxonomyChecker") {
    return runtimeSettings.dataCheckerModel || envSettings.dataCheckerModel || writerModel;
  }

  if (agentKind === "riskRewriter") {
    return runtimeSettings.revisionModel || envSettings.revisionModel || writerModel;
  }

  if (agentKind === "revision") {
    return runtimeSettings.revisionModel || envSettings.revisionModel || writerModel;
  }

  if (agentKind === "topicEvaluator") {
    return (
      runtimeSettings.topicEvaluatorModel ||
      envSettings.topicEvaluatorModel ||
      writerModel
    );
  }

  return writerModel;
}

function getProviderDefault(provider: string) {
  return PROVIDER_DEFAULTS[provider.toLowerCase()] ?? {
    baseURL: DEFAULT_MINIMAX_BASE_URL,
    model: DEFAULT_MINIMAX_MODEL
  };
}

function stripThinkBlocks(content: string) {
  return content.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

function extractJsonObject(content: string) {
  const withoutCodeFence = content
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  const start = withoutCodeFence.indexOf("{");
  const end = withoutCodeFence.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    return "";
  }

  return withoutCodeFence.slice(start, end + 1);
}
