import { z } from "zod";
import {
  buildHermesFeedbackSyncInput,
  hermesFeedbackSyncInstructions
} from "@/lib/prompts/hermesFeedbackSyncPrompt";
import {
  buildHermesStyleContextInput,
  hermesStyleContextInstructions
} from "@/lib/prompts/hermesStyleContextPrompt";
import type {
  HermesConnectionResult,
  HermesFeedbackPayload,
  HermesStyleContext,
  HermesStyleContextRequest,
  HermesSyncResult
} from "@/lib/hermes/types";

const DEFAULT_BASE_URL = "http://127.0.0.1:8642/v1";
const DEFAULT_MODEL = "hermes-agent";
const REQUEST_TIMEOUT_MS = 12000;

const styleContextSchema = z.object({
  toneRules: z.array(z.string()).catch([]),
  preferredPatterns: z.array(z.string()).catch([]),
  avoidPatterns: z.array(z.string()).catch([]),
  titleGuidance: z.array(z.string()).catch([]),
  structuralGuidance: z.array(z.string()).catch([]),
  relevantEditorialLessons: z.array(z.string()).catch([]),
  suggestedStyleTags: z.array(z.string()).catch([]),
  explicitFactBoundary: z
    .string()
    .catch("Hermes 上下文仅用于风格参考，不作为当前文章事实来源。")
});

const syncResultSchema = z.object({
  status: z.enum(["synced", "failed"]).catch("failed"),
  summary: z.string().catch("Hermes 已处理同步请求。"),
  storedLessons: z.array(z.string()).catch([]),
  createdOrUpdatedSkill: z.string().optional(),
  syncedAt: z.string().catch(() => new Date().toISOString())
});

export async function checkHermesConnection(): Promise<HermesConnectionResult> {
  const config = getHermesConfig();

  if (!config.enabled) {
    return {
      enabled: false,
      status: "disabled",
      baseUrl: config.baseUrl,
      model: config.model,
      supportsResponses: false,
      supportsSessionKey: false,
      message: "Hermes 未启用。"
    };
  }

  if (!config.apiKey) {
    return {
      enabled: true,
      status: "error",
      baseUrl: config.baseUrl,
      model: config.model,
      supportsResponses: false,
      supportsSessionKey: false,
      message: "Hermes 已启用，但未配置 HERMES_API_SERVER_KEY。"
    };
  }

  try {
    const rootUrl = config.baseUrl.replace(/\/v1\/?$/, "");
    const health = await fetchWithTimeout(`${rootUrl}/health`, {
      method: "GET"
    });
    const capabilities = await fetchWithTimeout(`${config.baseUrl}/capabilities`, {
      method: "GET",
      headers: { Authorization: `Bearer ${config.apiKey}` }
    });

    return {
      enabled: true,
      status: health.ok && capabilities.ok ? "connected" : "unavailable",
      baseUrl: config.baseUrl,
      model: config.model,
      supportsResponses: capabilities.ok,
      supportsSessionKey: true,
      message:
        health.ok && capabilities.ok
          ? "Hermes 已连接，可用于调性记忆与优秀案例同步。"
          : "Hermes API Server 暂不可用。"
    };
  } catch {
    return {
      enabled: true,
      status: "unavailable",
      baseUrl: config.baseUrl,
      model: config.model,
      supportsResponses: false,
      supportsSessionKey: true,
      message: "Hermes 暂不可用，本次未加载历史调性记忆。"
    };
  }
}

export async function retrieveStyleContext(
  input: HermesStyleContextRequest
): Promise<HermesStyleContext> {
  const config = assertHermesEnabled();
  const text = await callHermesResponses({
    config,
    input: buildHermesStyleContextInput(input),
    instructions: hermesStyleContextInstructions,
    store: false
  });
  const parsed = parseJsonObject(text);
  const context = styleContextSchema.parse(parsed);

  return {
    ...context,
    explicitFactBoundary:
      "Hermes 上下文仅用于风格参考，不作为当前文章事实来源。",
    retrievedAt: new Date().toISOString(),
    provider: "hermes"
  };
}

export async function syncEditorialFeedback(
  input: HermesFeedbackPayload
): Promise<HermesSyncResult> {
  return syncHermesMemory(input);
}

export async function syncExcellentExample(
  input: HermesFeedbackPayload
): Promise<HermesSyncResult> {
  return syncHermesMemory(input);
}

async function syncHermesMemory(
  input: HermesFeedbackPayload
): Promise<HermesSyncResult> {
  const config = assertHermesEnabled();
  const text = await callHermesResponses({
    config,
    input: buildHermesFeedbackSyncInput(input),
    instructions: hermesFeedbackSyncInstructions,
    store: true
  });
  const parsed = parseJsonObject(text);
  return syncResultSchema.parse(parsed);
}

async function callHermesResponses({
  config,
  input,
  instructions,
  store
}: {
  config: HermesConfig;
  input: string;
  instructions: string;
  store: boolean;
}) {
  const response = await fetchWithTimeout(`${config.baseUrl}/responses`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
      "X-Hermes-Session-Key": config.sessionKey
    },
    body: JSON.stringify({
      model: config.model,
      input,
      instructions,
      store
    })
  });

  if (!response.ok) {
    throw new Error("Hermes API 调用失败，请检查服务状态。");
  }

  const payload = (await response.json()) as unknown;
  const text = extractHermesText(payload);
  if (!text) {
    throw new Error("Hermes 返回内容为空。");
  }

  return stripThinkBlocks(text);
}

type HermesConfig = {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  model: string;
  sessionKey: string;
};

function getHermesConfig(): HermesConfig {
  return {
    enabled: process.env.HERMES_ENABLED === "true",
    baseUrl: process.env.HERMES_API_BASE_URL || DEFAULT_BASE_URL,
    apiKey: process.env.HERMES_API_SERVER_KEY || "",
    model: process.env.HERMES_MODEL || DEFAULT_MODEL,
    sessionKey: process.env.HERMES_SHARED_SESSION_KEY || ""
  };
}

function assertHermesEnabled() {
  const config = getHermesConfig();
  if (!config.enabled) {
    throw new Error("Hermes 未启用。");
  }
  if (!config.apiKey) {
    throw new Error("Hermes 已启用，但未配置 HERMES_API_SERVER_KEY。");
  }
  if (!config.sessionKey) {
    throw new Error("Hermes 已启用，但未配置 HERMES_SHARED_SESSION_KEY。");
  }
  return config;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

function extractHermesText(payload: unknown): string {
  if (typeof payload === "string") {
    return payload;
  }

  if (typeof payload !== "object" || payload === null) {
    return "";
  }

  const record = payload as Record<string, unknown>;
  if (typeof record.output_text === "string") {
    return record.output_text;
  }
  if (typeof record.text === "string") {
    return record.text;
  }
  if (typeof record.content === "string") {
    return record.content;
  }

  const output = record.output;
  if (Array.isArray(output)) {
    return output
      .map((item) => {
        if (typeof item === "string") return item;
        if (typeof item !== "object" || item === null) return "";
        const itemRecord = item as Record<string, unknown>;
        const content = itemRecord.content;
        if (typeof content === "string") return content;
        if (Array.isArray(content)) {
          return content
            .map((part) =>
              typeof part === "object" &&
              part !== null &&
              "text" in part &&
              typeof (part as { text: unknown }).text === "string"
                ? (part as { text: string }).text
                : ""
            )
            .join("\n");
        }
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }

  return "";
}

function parseJsonObject(text: string): unknown {
  const stripped = text.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Hermes 返回内容无法解析为 JSON。");
  }

  return JSON.parse(stripped.slice(start, end + 1)) as unknown;
}

function stripThinkBlocks(content: string) {
  return content.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}
