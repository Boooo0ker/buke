"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type LlmSettingsForm = {
  provider: string;
  apiKey: string;
  baseURL: string;
  model: string;
  scoutModel: string;
  editorModel: string;
  writerModel: string;
  dataCheckerModel: string;
  revisionModel: string;
  topicEvaluatorModel: string;
};

type ProviderPreset = {
  id: string;
  label: string;
  provider: string;
  baseURL: string;
  model: string;
};

type LlmSettingsResponse = {
  settings: Partial<LlmSettingsForm> & {
    apiKeyConfigured?: boolean;
    apiKeyLabel?: string;
  };
  effectiveSettings: Partial<LlmSettingsForm> & {
    apiKeyConfigured?: boolean;
    apiKeyLabel?: string;
  };
};

const emptyForm: LlmSettingsForm = {
  provider: "",
  apiKey: "",
  baseURL: "",
  model: "",
  scoutModel: "",
  editorModel: "",
  writerModel: "",
  dataCheckerModel: "",
  revisionModel: "",
  topicEvaluatorModel: ""
};

const providerPresets: ProviderPreset[] = [
  {
    id: "gemini",
    label: "Gemini",
    provider: "Gemini",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    model: "gemini-2.5-flash"
  },
  {
    id: "minimax",
    label: "MiniMax",
    provider: "MiniMax",
    baseURL: "https://api.minimaxi.com/v1",
    model: "MiniMax-M2.7"
  },
  {
    id: "openai",
    label: "OpenAI",
    provider: "OpenAI",
    baseURL: "https://api.openai.com/v1",
    model: "gpt-5.1"
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    provider: "DeepSeek",
    baseURL: "https://api.deepseek.com",
    model: "deepseek-v4-flash"
  },
  {
    id: "qwen",
    label: "通义千问 Qwen",
    provider: "Qwen",
    baseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen-plus"
  },
  {
    id: "moonshot",
    label: "Moonshot Kimi",
    provider: "Moonshot",
    baseURL: "https://api.moonshot.cn/v1",
    model: "kimi-k2-0711-preview"
  }
];

const agentModelFields: {
  key: keyof LlmSettingsForm;
  label: string;
  help: string;
}[] = [
  { key: "scoutModel", label: "情报员", help: "素材事实抽取" },
  { key: "editorModel", label: "总编", help: "选题策划" },
  { key: "writerModel", label: "笔杆子", help: "正文生成" },
  { key: "dataCheckerModel", label: "数据官", help: "来源核验" },
  { key: "revisionModel", label: "修改助手", help: "对话改稿" },
  { key: "topicEvaluatorModel", label: "选题雷达", help: "新闻池评估" }
];

export default function SettingsPage() {
  const [form, setForm] = useState<LlmSettingsForm>(emptyForm);
  const [effective, setEffective] = useState<LlmSettingsResponse["effectiveSettings"]>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    void loadSettings();
  }, []);

  async function loadSettings() {
    setIsLoading(true);
    setErrorMessage("");

    try {
      const response = await fetch("/api/settings/llm");
      if (!response.ok) {
        throw new Error("读取设置失败");
      }
      const payload = (await response.json()) as LlmSettingsResponse;
      setForm({
        ...emptyForm,
        ...payload.settings,
        apiKey: ""
      });
      setEffective(payload.effectiveSettings);
      setStatus("");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "读取设置失败");
    } finally {
      setIsLoading(false);
    }
  }

  async function saveSettings() {
    setIsSaving(true);
    setErrorMessage("");
    setStatus("");

    try {
      const response = await fetch("/api/settings/llm", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      if (!response.ok) {
        throw new Error("保存设置失败");
      }
      const payload = (await response.json()) as LlmSettingsResponse;
      setForm({
        ...emptyForm,
        ...payload.settings,
        apiKey: ""
      });
      setEffective(payload.effectiveSettings);
      setStatus("已保存，新设置会在下一次模型调用时生效。");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "保存设置失败");
    } finally {
      setIsSaving(false);
    }
  }

  function updateField(key: keyof LlmSettingsForm, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function applyProviderPreset(providerId: string) {
    const preset = providerPresets.find((item) => item.id === providerId);
    if (!preset) {
      setForm((current) => ({ ...current, provider: "" }));
      return;
    }

    setForm((current) => ({
      ...current,
      provider: preset.provider,
      baseURL: preset.baseURL,
      model: preset.model,
      scoutModel: preset.model,
      editorModel: preset.model,
      writerModel: preset.model,
      dataCheckerModel: preset.model,
      revisionModel: preset.model,
      topicEvaluatorModel: preset.model,
      apiKey: ""
    }));
  }

  const selectedProviderId =
    providerPresets.find((preset) => preset.provider === form.provider)?.id ??
    "custom";

  return (
    <main className="min-h-screen bg-panel text-slate-900">
      <header className="border-b border-line bg-ink px-6 py-5 text-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm text-blue-200">System Settings</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-normal">
              系统设置
            </h1>
          </div>
          <nav className="flex flex-wrap gap-2 text-sm">
            <NavLink href="/">首页</NavLink>
            <NavLink href="/write">写作台</NavLink>
            <NavLink href="/topic-pool">选题池</NavLink>
          </nav>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl gap-5 px-5 py-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="rounded border border-slate-200 bg-white p-5 shadow-soft">
          <div className="flex flex-col gap-2 border-b border-slate-100 pb-4">
            <h2 className="text-lg font-semibold">LLM 配置</h2>
            <p className="text-sm leading-6 text-slate-500">
              支持 OpenAI 兼容接口。保存后，下一次生成、核验、改稿或选题扫描会读取这里的配置。
            </p>
          </div>

          {isLoading ? (
            <p className="py-8 text-sm text-slate-500">正在读取设置...</p>
          ) : (
            <div className="mt-5 space-y-6">
              <div className="grid gap-4 md:grid-cols-2">
                <SelectField
                  label="供应商"
                  value={selectedProviderId}
                  options={[
                    ...providerPresets.map((preset) => ({
                      value: preset.id,
                      label: preset.label
                    })),
                    { value: "custom", label: "自定义 OpenAI 兼容接口" }
                  ]}
                  onChange={applyProviderPreset}
                />
                <TextField
                  label="默认模型"
                  value={form.model}
                  placeholder="例如 MiniMax-M2.7"
                  onChange={(value) => updateField("model", value)}
                />
                <TextField
                  label="Base URL"
                  value={form.baseURL}
                  placeholder="https://api.example.com/v1"
                  onChange={(value) => updateField("baseURL", value)}
                />
                <TextField
                  label="API Key"
                  value={form.apiKey}
                  placeholder={
                    effective.apiKeyLabel || "留空则保留当前已配置密钥"
                  }
                  type="password"
                  onChange={(value) => updateField("apiKey", value)}
                />
              </div>

              {selectedProviderId === "custom" && (
                <div className="rounded border border-slate-200 bg-slate-50 p-4">
                  <TextField
                    label="自定义供应商名称"
                    value={form.provider}
                    placeholder="例如：My LLM"
                    onChange={(value) => updateField("provider", value)}
                  />
                </div>
              )}

              <div className="border-t border-slate-100 pt-5">
                <h3 className="text-sm font-semibold text-slate-900">
                  分 Agent 模型
                </h3>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  留空时使用默认模型。数据官建议使用稳定、JSON 遵循能力强的模型。
                </p>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {agentModelFields.map((field) => (
                    <TextField
                      key={field.key}
                      label={field.label}
                      help={field.help}
                      value={form[field.key]}
                      placeholder={form.model || "使用默认模型"}
                      onChange={(value) => updateField(field.key, value)}
                    />
                  ))}
                </div>
              </div>

              {errorMessage && (
                <p className="rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                  {errorMessage}
                </p>
              )}
              {status && (
                <p className="rounded border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
                  {status}
                </p>
              )}

              <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-5">
                <button
                  type="button"
                  onClick={() => void saveSettings()}
                  disabled={isSaving}
                  className="rounded bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSaving ? "保存中..." : "保存设置"}
                </button>
                <button
                  type="button"
                  onClick={() => void loadSettings()}
                  disabled={isSaving}
                  className="rounded border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  重新读取
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-5">
          <div className="rounded border border-slate-200 bg-white p-5 shadow-soft">
            <p className="text-sm font-semibold text-slate-900">当前生效</p>
            <dl className="mt-4 space-y-3 text-sm">
              <InfoRow label="供应商" value={effective.provider || "未设置"} />
              <InfoRow label="默认模型" value={effective.model || "未设置"} />
              <InfoRow label="接口地址" value={effective.baseURL || "未设置"} />
              <InfoRow
                label="密钥"
                value={effective.apiKeyLabel || "未配置"}
              />
            </dl>
          </div>

          <div className="rounded border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-900">
            <p className="font-semibold">保存提醒</p>
            <p className="mt-2">
              这里的设置保存在本机项目目录，只用于当前开发服务。API Key 不会在页面回显完整内容。
            </p>
          </div>
        </aside>
      </section>
    </main>
  );
}

function TextField({
  label,
  help,
  value,
  placeholder,
  type = "text",
  onChange
}: {
  label: string;
  help?: string;
  value: string;
  placeholder?: string;
  type?: "text" | "password";
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-800">{label}</span>
      {help && <span className="ml-2 text-xs text-slate-400">{help}</span>}
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 w-full rounded border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:bg-white"
      />
    </label>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-800">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 w-full rounded border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-400 focus:bg-white"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-1 break-all font-semibold text-slate-900">{value}</dd>
    </div>
  );
}

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="rounded border border-white/20 px-3 py-2 text-slate-100 transition hover:bg-white/10"
    >
      {children}
    </Link>
  );
}
