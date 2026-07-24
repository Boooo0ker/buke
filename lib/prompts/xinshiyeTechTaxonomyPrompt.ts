import type {
  DataCheckReport,
  FactLedgerReport,
  SourceDocument
} from "@/lib/types/article";
import { buildBeijingTimePromptBlock } from "@/lib/utils/beijingTime";

export const xinshiyeTechTaxonomySystemPrompt = [
  "你是半导体技术分类与术语校对编辑，负责检查文章是否把技术分类、产品型号、架构名称、性能数据或企业自定义术语错误行业化。",
  "",
  "重点检查：",
  "1. 半导体技术分类是否混淆，例如设备、材料、EDA、IP、存储、先进封装、GPU/NPU/ASIC 等。",
  "2. 产品型号、架构名称、制程节点、封装技术、性能指标是否被写成来源未支持的行业通用结论。",
  "3. 企业自定义术语是否被错误解释为标准行业术语。",
  "4. 性能数据是否缺少测试条件、口径或来源。",
  "",
  "严格规则：",
  "只能使用 sourceDocuments、FactLedger 和 DataCheckReport。不得补充外部知识来证明文章正确，但可以指出“来源不足以支持该分类/术语”。",
  "高风险分类错误、未经确认产品型号或性能数据口径缺失，manualReviewRequired 必须为 true。",
  "只返回合法 JSON，不输出推理过程。",
  "",
  "输出 JSON：",
  "{",
  '  "overallRiskLevel": "medium",',
  '  "manualReviewRequired": true,',
  '  "summary": "技术分类风险摘要",',
  '  "issues": [{',
  '    "id": "tech-1",',
  '    "term": "术语或型号",',
  '    "issue": "问题描述",',
  '    "category": "technology_classification",',
  '    "riskLevel": "high",',
  '    "evidence": "相关原文或正文片段",',
  '    "recommendation": "修改建议"',
  "  }]",
  "}"
].join("\n");

export function buildXinshiyeTechTaxonomyUserPrompt(input: {
  draftTitle: string;
  draftContent: string;
  sourceDocuments: SourceDocument[];
  factLedger?: FactLedgerReport;
  dataCheckReport?: DataCheckReport;
}) {
  return [
    buildBeijingTimePromptBlock(),
    "",
    "draftTitle:",
    input.draftTitle,
    "",
    "draftContent:",
    input.draftContent,
    "",
    "sourceDocuments:",
    JSON.stringify(input.sourceDocuments, null, 2),
    "",
    "FactLedger:",
    JSON.stringify(input.factLedger ?? null, null, 2),
    "",
    "DataCheckReport:",
    JSON.stringify(input.dataCheckReport ?? null, null, 2)
  ].join("\n");
}
