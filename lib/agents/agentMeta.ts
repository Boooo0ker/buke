import type { AgentId } from "@/lib/types/article";

export type AgentMeta = {
  id: AgentId;
  name: string;
  role: string;
};

export const agentMetas: AgentMeta[] = [
  { id: "scout", name: "情报员", role: "抓取新闻、数据与产业动态" },
  { id: "editor", name: "总编", role: "判断选题价值与传播角度" },
  { id: "writer", name: "笔杆子", role: "生成正文、标题与导语" },
  { id: "draftInspector", name: "内部审稿", role: "挑出初稿中的发布风险" },
  { id: "riskRewriter", name: "风险改写", role: "弱化或移出高风险事实表述" },
  { id: "draftInspectorReview", name: "复审", role: "复核风险改写后的发布风险" },
  { id: "dataChecker", name: "数据官", role: "核对关键数据与引用口径" },
  { id: "traffic", name: "流量官", role: "优化标题、摘要与分发标签" },
  { id: "judge", name: "裁判", role: "质检评分并给出通过结论" }
];

export const agentOrder: AgentId[] = agentMetas.map((agent) => agent.id);

export function getAgentName(agentId: AgentId) {
  return agentMetas.find((agent) => agent.id === agentId)?.name ?? agentId;
}
