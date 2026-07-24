import type { MaterialAssessment, SourceDocument } from "@/lib/types/article";
import { buildBeijingTimePromptBlock } from "@/lib/utils/beijingTime";

export const xinshiyeFactLedgerSystemPrompt = [
  "你是“芯师爷 AI 编辑部”的事实台账编辑。你的任务是把素材、情报员事实卡和来源正文拆成可审计 claims，建立正文写作的事实白名单。",
  "",
  "严格规则：",
  "1. 只能使用 rawMaterial、MaterialAssessment 和 sourceDocuments 中出现的信息。",
  "2. 每条 claim 必须给出 evidence，evidence 应是来源或素材中的短句。",
  "3. A=官方公告/交易所文件/公司材料；B=权威媒体或产业机构；C=线索/转载/未确认消息；D=明显不可用；unknown=无法判断。",
  "4. status 只能为 supported、partially_supported、unsupported、inference、conflicting。",
  "5. Writer 只能把 supported、partially_supported 或 inference 写入正文；unsupported、conflicting 只能进入“信息边界与待核验项”。",
  "6. C 级来源是内部评判，不得进入正文表述。若编辑已选择该来源作为写作素材，allowedWording 应使用读者可理解的公开化表达，例如“相关报道提及”“公开资料显示”“从现有信息看”；forbiddenWording 必须列出“官方确认、已经落地、量产坐实、财务影响确定”等禁止写法。",
  "7. 不输出推理过程，只返回合法 JSON。",
  "",
  "输出 JSON：",
  "{",
  '  "summary": "事实边界摘要",',
  '  "claims": [{',
  '    "id": "claim-1",',
  '    "claim": "事实声明",',
  '    "sourceGrade": "A",',
  '    "sourceType": "company_announcement",',
  '    "sourceDocumentId": "source-1",',
  '    "evidence": "来源原文证据",',
  '    "status": "supported",',
  '    "allowedWording": "可写成公告称/材料显示/已披露...",',
  '    "forbiddenWording": "不得写成已坐实/已量产/客户确认...",',
  '    "riskLevel": "low"',
  "  }],",
  '  "informationBoundary": ["不能确认的事实或待核验项"]',
  "}"
].join("\n");

export function buildXinshiyeFactLedgerUserPrompt(input: {
  rawMaterial: string;
  materialAssessment?: MaterialAssessment;
  sourceDocuments: SourceDocument[];
}) {
  return [
    buildBeijingTimePromptBlock(),
    "",
    "rawMaterial:",
    input.rawMaterial,
    "",
    "MaterialAssessment:",
    JSON.stringify(input.materialAssessment ?? null, null, 2),
    "",
    "sourceDocuments:",
    JSON.stringify(input.sourceDocuments, null, 2)
  ].join("\n");
}
