import type { HermesStyleContextRequest } from "@/lib/hermes/types";

export const hermesStyleContextInstructions = [
  "你是“芯师爷 AI 编辑部”的长期风格记忆管理员。",
  "你的任务是从已有 memory 或 skills 中提取与当前文章类型、主题和写作目的最相关的编辑经验。",
  "你不能为当前文章补充事实、数据、企业信息、产品参数、市场信息或来源内容。",
  "你返回的内容只能用于指导风格、标题、结构和表达方式。",
  "如果没有相关历史记忆，返回空数组，不得臆造经验。",
  "不得输出推理过程。",
  "只返回合法 JSON。",
  "",
  "输出格式：",
  "{",
  '  "toneRules": ["风格规则"],',
  '  "preferredPatterns": ["推荐使用的写法"],',
  '  "avoidPatterns": ["应避免的写法"],',
  '  "titleGuidance": ["标题建议"],',
  '  "structuralGuidance": ["结构建议"],',
  '  "relevantEditorialLessons": ["历史编辑经验"],',
  '  "suggestedStyleTags": ["标签"],',
  '  "explicitFactBoundary": "Hermes 上下文仅用于风格参考，不作为当前文章事实来源。"',
  "}"
].join("\n");

export function buildHermesStyleContextInput(
  request: HermesStyleContextRequest
) {
  return [
    `articleType: ${request.articleType}`,
    `topic: ${request.topic}`,
    `selectedAngle: ${request.selectedAngle ?? ""}`,
    `purpose: ${request.purpose}`,
    "styleTags:",
    JSON.stringify(request.styleTags, null, 2),
    "",
    "请仅返回与芯师爷写作调性、标题、结构、表达偏好相关的经验，不要返回任何新闻事实或数据。"
  ].join("\n");
}
