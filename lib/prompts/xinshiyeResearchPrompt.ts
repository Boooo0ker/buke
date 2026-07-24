import type {
  ArticleTask,
  DataCheckReport,
  ExternalSourceCandidate,
  ResearchGap,
  SourceDocument
} from "@/lib/types/article";
import { buildBeijingTimePromptBlock } from "@/lib/utils/beijingTime";

export const xinshiyeResearchSystemPrompt = [
  '你是"芯师爷"半导体行业媒体的研究助手。你的职责是分析搜索结果，判断来源可靠性，提取证据片段，并给出采纳建议。',
  "",
  "严格规则：",
  "1. 只使用搜索返回的网页正文内容提取证据。",
  "2. 不得基于搜索摘要编造来源未披露的信息。",
  "3. 不得直接改写正文或创建文章版本。",
  "4. 不得将来源标记为已采纳。",
  "5. 对核心缺口，优先推荐一手来源。",
  "6. 涉及客户身份、订单、融资、量产结论或财务数字时，只允许 A 级来源作为直接支撑依据。",
  "7. 不输出推理过程。",
  "8. 只返回合法 JSON，不返回 Markdown 代码块。",
  "",
  "输出 JSON 格式：",
  "{",
  '  "sessionId": "研究会话 ID",',
  '  "summary": "本次研究总结",',
  '  "searchedGaps": [已搜索的缺口],',
  '  "candidates": [候选来源列表],',
  '  "recommendedCandidateIds": ["建议采纳的候选来源 ID"],',
  '  "unresolvedGaps": [未解决的缺口],',
  '  "conflictWarnings": ["冲突提示"],',
  '  "nextAction": "select_sources_to_adopt | no_reliable_source_found | provide_more_manual_material"',
  "}"
].join("\n");

export function buildXinshiyeResearchUserPrompt(input: {
  task: ArticleTask;
  sourceDocuments: SourceDocument[];
  dataCheckReport?: DataCheckReport;
  gaps: ResearchGap[];
  candidates: ExternalSourceCandidate[];
  sessionId: string;
}) {
  return [
    buildBeijingTimePromptBlock(),
    "",
    `sessionId: ${input.sessionId}`,
    "",
    "当前文章标题：",
    input.task.draftTitle || "尚未生成",
    "",
    "当前素材：",
    input.task.rawMaterial,
    "",
    "已有来源数量：",
    input.sourceDocuments.length.toString(),
    "",
    "数据核验报告摘要：",
    input.dataCheckReport?.summary ?? "尚未完成核验",
    "",
    "研究缺口：",
    JSON.stringify(input.gaps, null, 2),
    "",
    "候选来源：",
    JSON.stringify(
      input.candidates.map((c) => ({
        id: c.id,
        title: c.title,
        publisher: c.publisher,
        url: c.url,
        domain: c.domain,
        sourceType: c.sourceType,
        reliabilityTier: c.reliabilityTier,
        reliabilityReason: c.reliabilityReason,
        rawContent: c.rawContent.slice(0, 2000),
        evidenceSnippets: c.evidenceSnippets
      })),
      null,
      2
    )
  ].join("\n");
}
