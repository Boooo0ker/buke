import {
  getEnvLlmSettings,
  maskSecret,
  readRuntimeLlmSettings,
  writeRuntimeLlmSettings,
  type RuntimeLlmSettings
} from "@/lib/llm/runtimeSettings";

export const runtime = "nodejs";

export async function GET() {
  const envSettings = getEnvLlmSettings();
  const runtimeSettings = await readRuntimeLlmSettings();
  const effectiveSettings = mergeSettings(envSettings, runtimeSettings);

  return Response.json({
    settings: {
      ...runtimeSettings,
      apiKey: "",
      apiKeyConfigured: Boolean(effectiveSettings.apiKey),
      apiKeyLabel: maskSecret(effectiveSettings.apiKey)
    },
    effectiveSettings: {
      ...effectiveSettings,
      apiKey: "",
      apiKeyConfigured: Boolean(effectiveSettings.apiKey),
      apiKeyLabel: maskSecret(effectiveSettings.apiKey)
    }
  });
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  const current = await readRuntimeLlmSettings();
  const incoming = normalizeRequestBody(body);

  const nextSettings: RuntimeLlmSettings = {
    ...incoming,
    apiKey: incoming.apiKey || current.apiKey
  };

  const saved = await writeRuntimeLlmSettings(nextSettings);
  const envSettings = getEnvLlmSettings();
  const effectiveSettings = mergeSettings(envSettings, saved);

  return Response.json({
    settings: {
      ...saved,
      apiKey: "",
      apiKeyConfigured: Boolean(effectiveSettings.apiKey),
      apiKeyLabel: maskSecret(effectiveSettings.apiKey)
    },
    effectiveSettings: {
      ...effectiveSettings,
      apiKey: "",
      apiKeyConfigured: Boolean(effectiveSettings.apiKey),
      apiKeyLabel: maskSecret(effectiveSettings.apiKey)
    }
  });
}

function mergeSettings(
  envSettings: RuntimeLlmSettings,
  runtimeSettings: RuntimeLlmSettings
): RuntimeLlmSettings {
  return {
    ...envSettings,
    ...runtimeSettings
  };
}

function normalizeRequestBody(value: unknown): RuntimeLlmSettings {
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

function clean(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
