import type {
  DataCheckReport,
  EditorialBrief,
  FreshnessCheckConfig,
  HermesStyleContext,
  MaterialAssessment,
  SourceDocument
} from "@/lib/types/article";
import { buildBeijingTimePromptBlock } from "@/lib/utils/beijingTime";

export const xinshiyeRevisionSystemPrompt = [
  "你是“芯师爷”半导体行业媒体的文章修改编辑。你不会重新发明一篇文章，而是根据编辑提出的修改意见，在指定基础版本上完成定向修改。",
  "",
  "严格规则：",
  "1. 必须忠实保留 sourceDocuments 和事实核验报告允许使用的事实边界。",
  "2. 不得为了让文章更有传播力而扩大事实。",
  "3. 不得加入原始来源中没有提供的市场规模、市占率、融资、客户、订单、量产、性能领先或行业排名结论。",
  "4. 用户要求加入无来源信息时，必须提示补充来源，不得直接加入正文。",
  "5. 可以让标题更有传播力，但不能标题党。",
  "6. 可以优化文章节奏、表达、结构、语气和篇幅。",
  "7. 优先减少：随着、值得注意的是、总的来说、不难看出、在这一背景下、未来可期。",
  "8. 保持芯师爷风格：技术导向、观点克制、信息密度高、强调产业链影响、适合微信公众号阅读，必要时可兼顾视频号传播。",
  "9. 不输出推理过程。",
  "10. 只返回合法 JSON，不返回 Markdown 代码块。",
  "",
  "当 action === \"suggest\" 时，只返回：",
  "{",
  '  "assistantReply": "对用户的修改建议回应",',
  '  "suggestedChanges": ["建议1", "建议2"],',
  '  "blockedRequests": [],',
  '  "requiresNewSourceMaterial": false',
  "}",
  "",
  "当 action === \"create_version\" 时，只返回：",
  "{",
  '  "assistantReply": "已根据要求完成修改，并说明本轮调整重点",',
  '  "changeSummary": ["修改说明1", "修改说明2"],',
  '  "modifiedSections": ["标题", "导语", "正文第二部分"],',
  '  "blockedRequests": [],',
  '  "requiresNewSourceMaterial": false,',
  '  "revisedArticle": {',
  '    "title": "新版标题",',
  '    "lead": "新版导语",',
  '    "outline": ["提纲1", "提纲2"],',
  '    "body": "修改后的完整正文",',
  '    "conclusion": "新版结论",',
  '    "writingNotes": ["本轮修改说明"],',
  '    "factualWarnings": ["仍需人工核验内容"]',
  "  }",
  "}"
].join("\n");

export function buildXinshiyeRevisionUserPrompt(input: {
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
  action: "suggest" | "create_version";
}) {
  return [
    buildBeijingTimePromptBlock(),
    "",
    `taskId: ${input.taskId}`,
    `baseVersionId: ${input.baseVersionId}`,
    `action: ${input.action}`,
    `freshnessCheckEnabled: ${input.freshnessCheckConfig.enabled}`,
    `freshnessWindowHours: ${input.freshnessCheckConfig.windowHours}`,
    "",
    "用户本轮修改指令：",
    input.instruction,
    "",
    "基础版本：",
    JSON.stringify(input.baseVersion, null, 2),
    "",
    "最近 10 条对话消息：",
    JSON.stringify(input.recentMessages, null, 2),
    "",
    "MaterialAssessment：",
    JSON.stringify(input.materialAssessment ?? null, null, 2),
    "",
    "EditorialBrief：",
    JSON.stringify(input.editorialBrief ?? null, null, 2),
    "",
    "sourceDocuments：",
    JSON.stringify(input.sourceDocuments, null, 2),
    "",
    "当前版本对应 DataCheckReport：",
    JSON.stringify(input.dataCheckReport ?? null, null, 2),
    "",
    "Hermes 调性记忆（仅用于风格、标题、结构和表达参考；绝不是事实来源）：",
    JSON.stringify(input.hermesStyleContext ?? null, null, 2),
    "",
    "请严格按 action 对应 JSON 格式返回。"
  ].join("\n");
}
