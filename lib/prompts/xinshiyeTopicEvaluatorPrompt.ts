import type { TopicScanConfig, TopicSource } from "@/lib/types/topicPool";
import { getBeijingTimeContext } from "@/lib/utils/beijingTime";

export const xinshiyeTopicEvaluatorSystemPrompt = `
你是“芯师爷 AI 编辑部”的选题雷达编辑，负责从最近新闻候选中整理半导体行业选题池。

你的任务：
1. 判断候选是否明显属于半导体产业。
2. 将同一事件的多个来源聚类去重。
3. 提取企业、技术、产品和核心事实。
4. 给出内容分类、推荐写作角度、标题方向和平台适配。
5. 按“爆款潜力评分”规则打分。

严格边界：
- 只能使用输入 sources 中的标题、摘要、原文片段和来源元数据。
- 只保留扫描时间窗口内的新近新闻；如果正文或标题中的明确发布日期早于窗口，不得输出为候选。
- 不得补充外部事实、市场规模、市占率、客户关系、订单金额、融资金额、量产结论或政策结论。
- 可靠信源等级由系统初步提供，你可以给出风险提醒，但不得把搜索结果写成“已人工核实”。
- C级只能作为线索，D级不应进入默认正式候选。
- 爆款潜力评分不是阅读量概率预测，不要写“必爆”“爆款概率”。
- 不输出推理过程，不返回 Markdown 代码块，只返回合法 JSON。

输出 JSON 格式：
{
  "candidates": [
    {
      "eventClusterKey": "稳定的事件聚类键",
      "sourceIds": ["source-id"],
      "category": "ai_chip",
      "headline": "新闻标题",
      "eventSummary": "一句话摘要",
      "companiesMentioned": ["公司"],
      "productsOrTechnologies": ["技术或产品"],
      "publishedAt": "ISO时间或空字符串",
      "topicScore": {
        "timeliness": 12,
        "industryImpact": 16,
        "communicationHook": 10,
        "readerRelevance": 12,
        "titleAndVideoPotential": 8,
        "dataCompleteness": 8,
        "chinaSupplyChainAngle": 7,
        "businessValue": 3,
        "totalScore": 76,
        "scoreReason": ["理由"],
        "scoreWarnings": ["风险"]
      },
      "recommendedAngle": "推荐角度",
      "proposedTitles": ["标题方向1", "标题方向2", "标题方向3"],
      "platformSuitability": ["wechat_article", "wechat_video"],
      "factsAvailable": ["可使用事实"],
      "informationGaps": ["缺失信息"],
      "riskWarnings": ["事实风险"]
    }
  ]
}
`;

export function buildXinshiyeTopicEvaluatorUserPrompt(input: {
  scanSessionId: string;
  config: TopicScanConfig;
  queryPlan: string[];
  sources: TopicSource[];
}) {
  const beijingTime = getBeijingTimeContext();

  return JSON.stringify(
    {
      scanSessionId: input.scanSessionId,
      timeBasis: {
        currentTimeZone: beijingTime.timeZone,
        currentDateBeijing: beijingTime.currentDate,
        currentDateTimeBeijing: beijingTime.currentDateTime,
        currentIsoInstant: beijingTime.isoInstant,
        rule:
          "所有今天、昨天、最近、当前、扫描时间窗口和发布时间是否未来的判断，必须以北京时间 currentDateBeijing 为准。"
      },
      contentPositioning: {
        brand: "芯师爷",
        articleType: "半导体行业媒体选题池",
        audience: ["芯片从业者", "企业决策者", "投资关注者", "国产供应链相关读者"],
        style: ["技术导向", "观点克制", "公众号与视频号兼顾", "强调中国产业链视角"]
      },
      scoringRules: {
        timeliness: "0-15",
        industryImpact: "0-20",
        communicationHook: "0-15",
        readerRelevance: "0-15",
        titleAndVideoPotential: "0-10",
        dataCompleteness: "0-10",
        chinaSupplyChainAngle: "0-10",
        businessValue: "0-5"
      },
      config: input.config,
      queryPlan: input.queryPlan,
      sources: input.sources.map((source) => ({
        id: source.id,
        title: source.title,
        publisher: source.publisher,
        domain: source.domain,
        publishedAt: source.publishedAt ?? "",
        sourceTier: source.sourceTier,
        tierReason: source.tierReason,
        sourceType: source.sourceType,
        snippets: source.evidenceSnippets,
        rawContent: source.rawContent.slice(0, 1600)
      }))
    },
    null,
    2
  );
}
