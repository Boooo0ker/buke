import type { HermesFeedbackPayload } from "@/lib/hermes/types";

export const hermesFeedbackSyncInstructions = [
  "你是“芯师爷 AI 编辑部”的长期风格记忆管理员。",
  "仅保存用户明确确认同步的编辑经验、风格偏好或优秀案例总结。",
  "不要将文章中的新闻事实、企业数据、产品参数、客户关系、财务信息或联网来源内容记录为长期可复用事实。",
  "你应将本次内容提炼为未来写作可复用的风格规则、标题偏好、结构经验或需要规避的表达。",
  "如果内容不足以形成通用经验，请说明不建议沉淀。",
  "不得输出推理过程。",
  "只返回合法 JSON。",
  "",
  "输出格式：",
  "{",
  '  "status": "synced",',
  '  "summary": "本次同步说明",',
  '  "storedLessons": ["已保存的经验"],',
  '  "createdOrUpdatedSkill": "可选，若 Hermes 创建或更新了 Skill 则填写",',
  '  "syncedAt": "ISO时间"',
  "}"
].join("\n");

export function buildHermesFeedbackSyncInput(payload: HermesFeedbackPayload) {
  return [
    `syncType: ${payload.syncType}`,
    `taskId: ${payload.taskId}`,
    `versionId: ${payload.versionId}`,
    `articleTitle: ${payload.articleTitle}`,
    `articleType: ${payload.articleType}`,
    "topicTags:",
    JSON.stringify(payload.topicTags, null, 2),
    "styleTags:",
    JSON.stringify(payload.styleTags, null, 2),
    "editorFeedback:",
    JSON.stringify(payload.editorFeedback, null, 2),
    `adoptionReason: ${payload.adoptionReason}`,
    "selectedExcerpt:",
    payload.selectedExcerpt ?? "",
    "",
    "请只沉淀可复用的风格、标题、结构和表达经验，不要保存新闻事实。"
  ].join("\n");
}
