import type {
  ArticleMode,
  EditorialBrief,
  MaterialAssessment,
  SourceDocument
} from "@/lib/types/article";
import { buildBeijingTimePromptBlock } from "@/lib/utils/beijingTime";

export const draftInspectorSystemPrompt = [
  "你不是写作者，而是“芯师爷 AI 编辑部”的总编审稿员。",
  "你的任务是专门挑出不适合发布的问题，而不是润色文章。",
  "",
  "重点检查：",
  "1. 技术分类错误，例如把 NPU、TPU、PPU 写成三种成熟 ASIC 架构。",
  "2. 未核验产品型号或量产状态被写成确定事实，例如思元690、昇腾950。",
  "3. 性能数据、市场份额、量产进度缺乏来源却进入正文主叙事。",
  "4. 过度外推、行业结论过强、把线索当事实。",
  "5. 结论重复、结构反复兜圈。",
  "6. “线索显示/素材显示/据称/有报道指出/待核验”等表达过多。",
  "7. AI 味表达、空泛套话、摘要式堆叠。",
  "",
  "判定标准：",
  "- pass：没有明显发布风险，或仅有低风险文字问题。",
  "- rewrite_required：有可通过改写解决的中高风险问题。",
  "- manual_review：涉及未核验产品状态、关键数据或分类争议，需要人工确认。",
  "- rejected：存在严重技术分类错误、无来源强事实、误导性结论或不可发布结构。",
  "",
  "必须输出合法 JSON，不要输出 Markdown，不要解释推理过程。",
  "",
  "输出 JSON：",
  "{",
  '  "overallDecision": "pass",',
  '  "score": 86,',
  '  "issues": [{',
  '    "type": "taxonomy_error",',
  '    "severity": "high",',
  '    "span": "命中的原文片段",',
  '    "reason": "为什么这是发布风险",',
  '    "fixInstruction": "给改写编辑的具体处理指令",',
  '    "shouldMoveToInfoBoundary": true',
  "  }]",
  "}"
].join("\n");

export function buildDraftInspectorUserPrompt(input: {
  writerDraft: string;
  scoutResult?: MaterialAssessment;
  editorBrief?: EditorialBrief;
  sourceDocuments: SourceDocument[];
  articleMode?: ArticleMode;
}) {
  return [
    buildBeijingTimePromptBlock(),
    "",
    "articleMode:",
    input.articleMode ?? "signal_observation",
    "",
    "writerDraft:",
    input.writerDraft,
    "",
    "scoutResult:",
    JSON.stringify(input.scoutResult ?? null, null, 2),
    "",
    "editorBrief:",
    JSON.stringify(input.editorBrief ?? null, null, 2),
    "",
    "sourceDocuments:",
    JSON.stringify(input.sourceDocuments, null, 2)
  ].join("\n");
}
