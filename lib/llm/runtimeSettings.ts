import { readFile, writeFile } from "fs/promises";
import path from "path";

export type RuntimeLlmSettings = {
  provider?: string;
  apiKey?: string;
  baseURL?: string;
  model?: string;
  scoutModel?: string;
  editorModel?: string;
  writerModel?: string;
  dataCheckerModel?: string;
  revisionModel?: string;
  topicEvaluatorModel?: string;
};

const runtimeSettingsPath = path.join(
  process.cwd(),
  ".runtime-llm-settings.json"
);

export async function readRuntimeLlmSettings(): Promise<RuntimeLlmSettings> {
  try {
    const raw = await readFile(runtimeSettingsPath, "utf8");
    return normalizeRuntimeLlmSettings(JSON.parse(raw));
  } catch {
    return {};
  }
}

export async function writeRuntimeLlmSettings(
  settings: RuntimeLlmSettings
): Promise<RuntimeLlmSettings> {
  const normalized = normalizeRuntimeLlmSettings(settings);
  await writeFile(
    runtimeSettingsPath,
    `${JSON.stringify(normalized, null, 2)}\n`,
    "utf8"
  );
  return normalized;
}

export function getEnvLlmSettings(): RuntimeLlmSettings {
  const provider = process.env.LLM_PROVIDER || inferEnvProvider();

  return normalizeRuntimeLlmSettings({
    provider,
    apiKey:
      process.env.LLM_API_KEY ||
      process.env.DEEPSEEK_API_KEY ||
      process.env.MINIMAX_API_KEY,
    baseURL:
      process.env.LLM_BASE_URL ||
      process.env.DEEPSEEK_BASE_URL ||
      process.env.MINIMAX_BASE_URL,
    model:
      process.env.LLM_MODEL ||
      process.env.LLM_WRITER_MODEL ||
      process.env.DEEPSEEK_MODEL ||
      process.env.MINIMAX_WRITER_MODEL,
    scoutModel:
      process.env.LLM_SCOUT_MODEL ||
      process.env.DEEPSEEK_SCOUT_MODEL ||
      process.env.MINIMAX_SCOUT_MODEL,
    editorModel:
      process.env.LLM_EDITOR_MODEL ||
      process.env.DEEPSEEK_EDITOR_MODEL ||
      process.env.MINIMAX_EDITOR_MODEL,
    writerModel: process.env.LLM_WRITER_MODEL || process.env.DEEPSEEK_WRITER_MODEL,
    dataCheckerModel:
      process.env.LLM_DATA_CHECKER_MODEL ||
      process.env.DEEPSEEK_DATA_CHECKER_MODEL ||
      process.env.MINIMAX_DATA_CHECKER_MODEL,
    revisionModel:
      process.env.LLM_REVISION_MODEL || process.env.DEEPSEEK_REVISION_MODEL,
    topicEvaluatorModel:
      process.env.LLM_TOPIC_EVALUATOR_MODEL ||
      process.env.DEEPSEEK_TOPIC_EVALUATOR_MODEL
  });
}

export function maskSecret(value?: string) {
  if (!value) {
    return "";
  }
  if (value.length <= 8) {
    return "已配置";
  }
  return `已配置，末尾 ${value.slice(-4)}`;
}

function normalizeRuntimeLlmSettings(value: unknown): RuntimeLlmSettings {
  if (!value || typeof value !== "object") {
    return {};
  }

  const record = value as Record<string, unknown>;
  return {
    provider: clean(record.provider),
    apiKey: clean(record.apiKey),
    baseURL: clean(record.baseURL),
    model: clean(record.model),
    scoutModel: clean(record.scoutModel),
    editorModel: clean(record.editorModel),
    writerModel: clean(record.writerModel),
    dataCheckerModel: clean(record.dataCheckerModel),
    revisionModel: clean(record.revisionModel),
    topicEvaluatorModel: clean(record.topicEvaluatorModel)
  };
}

function inferEnvProvider(): string {
  if (process.env.DEEPSEEK_API_KEY || process.env.DEEPSEEK_BASE_URL) {
    return "DeepSeek";
  }
  return "MiniMax";
}

function clean(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
